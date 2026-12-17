# Log Redactor — mask keys, emails, and cards without touching anything else

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/kampungamanah/log-redactor-b24/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/kampungamanah/log-redactor-b24/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

Logs are where secrets go to be copied forever. A support engineer
pastes a trace into a ticket, the trace carries a live API key, an
email address, and a card number, and now all three live in a system
nobody audits. This entry is the boring, careful answer to that: a
single Node program that scrubs exactly three shapes of secret out of
a log file and leaves every other byte — spacing, carriage returns,
a missing final newline — precisely where it found it.

## What gets masked

Three substitutions, always in this order:

| Pass | Shape | Becomes |
|------|-------|---------|
| 1 | API keys: `sk_`, `pk_`, or `mfk_` plus at least 12 key characters | `[KEY]` |
| 2 | Email addresses | `[EMAIL]` |
| 3 | 16-digit card sequences in four groups of four | `[CARD]` |

```text
user=alice@example.com token=sk_live_9fK2mQ7xR4tW8zB1 card=4532-1111-2222-3333 ok=200
```
becomes
```text
user=[EMAIL] token=[KEY] card=[CARD] ok=200
```

## Why the order is the whole design

The three passes look independent, but they are not, and pretending
otherwise is how redactors leak. Consider a key that happens to sit
inside an email's local part, as in `john.sk_abcdefghijklmnop@corp.com`.
If emails were masked first, the whole address would collapse to
`[EMAIL]` and the output would look clean — yet the brief's answer
masks the key first, leaving `john.[KEY]@corp.com`, which is no
longer an email at all. Byte-for-byte grading cares about that
difference, and so should anyone diffing redacted logs.

The interaction runs the other way too. An address typed directly
against a card number, `alice@example.com4532111122223333`, hides
the card from the card pattern, because the digit run is glued to a
letter and the pattern demands a word boundary. Mask the email
first and the text becomes `[EMAIL]4532111122223333`; the closing
bracket is a non-word character, the boundary appears, and the card
is caught. A single combined pass — one regex with three
alternatives — can never see that, because its later alternatives
never observe what its earlier ones wrote. Three sequential
whole-text passes are not an implementation detail here; they are
the semantics.

The patterns also keep their individual quirks, deliberately. The
key pattern has no word boundary, so `disk_usage_bytes_total`
really does lose its tail to `[KEY]` — that is what the pattern
says, and a redactor that "improves" it diverges from spec. The
card pattern is the opposite: it insists on boundaries, so digits
glued to a letter or an underscore survive, while a card preceded
by an accented letter is caught, because JavaScript's `\b` only
counts ASCII word characters. Reimplementing any of this by hand
invites exactly the off-by-one divergences that byte-exact grading
punishes, which is why this entry applies the three specified
regular expressions directly rather than approximating them with a
scanner.

## Running it

```sh
node main.ts
```

The program looks for the single `<id>.in` file in `/input`, reads
it in one piece (chunked decoding could split a multi-byte
character across a buffer edge, and logs are full of accented names
and emoji), applies the three passes, and writes `/output/<id>.out`
with mode `0644`. `main.ts` is a one-line bridge to `main.mjs`,
where the work lives. Node's standard library only; nothing to
install.

## Verification

Every public example from the bounty kit — the brief line, the edge
cases, the blank-line file, and the 1.8 MB practice log — comes out
byte-for-byte identical to the reference output. On top of that,
the entry was fuzzed against an independent Python implementation
of the same three patterns over hundreds of generated logs mixing
real secrets with near-misses: 11-character keys that must survive,
uppercase prefixes, cards with dot separators, addresses followed
by digits, Unicode text, CRLF endings, and files with no final
newline. Zero byte mismatches.

## License

MIT — see [LICENSE](LICENSE).
