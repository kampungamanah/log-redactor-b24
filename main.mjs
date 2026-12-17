// Log secret redactor.
//
// Three substitutions, run in the brief's order on the whole text:
// API keys first, then email addresses, then card numbers. The
// order is observable, not cosmetic. A key hiding inside an email
// local part (john.sk_...@corp) has to be masked before the email
// pass sees it, because what remains — john.[KEY]@corp — is no
// longer an address. In the other direction, an email glued
// straight onto a card number only exposes that card once the
// email has become [EMAIL]: the closing bracket supplies the word
// boundary the card pattern demands. Any other sequence, or one
// fused alternation pass, produces different bytes on exactly
// those inputs, so the passes stay separate and sequential, each
// feeding the next.
//
// The text is handled byte-for-byte through a latin1 view of the
// file rather than a UTF-8 decode. That is safe here, and only
// here, because every character the three patterns can name is
// ASCII: a match can never start, end, or pass through a byte of
// a multi-byte UTF-8 sequence, and JavaScript's \b treats every
// byte at or above 0x80 as a non-word character exactly as it
// treats the decoded character. So the byte view finds the same
// matches in the same places, while skipping the decode/encode
// round trip entirely — and, just as important, it cannot mangle
// a character the way chunked decoding can when a multi-byte
// sequence straddles a buffer edge. Unmatched bytes — CRs,
// trailing spaces, a missing final newline — pass through
// untouched because nothing ever re-encodes them.

import fs from 'node:fs';

// The harness drops exactly one "<id>.in" file into /input; find
// it rather than guessing the id, and mirror the id into /output.
let inputName = '';
for (const entry of fs.readdirSync('/input')) {
  if (entry.endsWith('.in')) {
    inputName = entry;
    break;
  }
}
const caseId = inputName.slice(0, inputName.length - 3);

const rawLog = fs.readFileSync('/input/' + inputName, 'latin1');

// Pass 1 — API keys. No word boundary, on purpose: the tail of
// "disk_usage_bytes_total" really is key-shaped, and the brief
// wants it masked.
const afterKeys = rawLog.replace(/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');

// Pass 2 — email addresses, scanned over the key-masked text so a
// key that formed part of an address cannot resurrect it.
const afterEmails = afterKeys.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]');

// Pass 3 — 16-digit card sequences in four groups of four, gaps
// empty, a dash, or a space. This is the one pattern that insists
// on word boundaries, so digits glued to a letter or underscore
// survive.
const sanitized = afterEmails.replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');

const outputPath = '/output/' + caseId + '.out';
fs.writeFileSync(outputPath, sanitized, 'latin1');
fs.chmodSync(outputPath, 0o644);
