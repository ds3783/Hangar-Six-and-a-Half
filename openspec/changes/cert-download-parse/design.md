## 1. Cause

`parseGetInfo` (`src/tools/cert/namecheap.ts`) requires `CertificateDetails/CaCertificates`. The shape was an assumption (`cert-auto-renew` design, U2). The real run fails there, after the leaf under `CertificateDetails/Certificates/Certificate` was already read successfully.

## 2. Expected shape

From `github.com/xiefulaithu/go-namecheap` (`ssl.go`); not checked against a real response or the official documentation.

```xml
<CertificateDetails>
  <Certificates CertificateReturned="true" ReturnType="INDIVIDUAL">
    <Certificate><![CDATA[-----BEGIN CERTIFICATE----- …]]></Certificate>
    <CaCertificates>
      <Certificate Type="INTERMEDIATE">
        <Certificate><![CDATA[-----BEGIN CERTIFICATE----- …]]></Certificate>
      </Certificate>
    </CaCertificates>
  </Certificates>
</CertificateDetails>
```

## 3. Parsing

Because the shape is unverified and another wrong guess blocks the owner's run again, both variants are tolerated at each of the two points:

1. **Container:** `CertificateDetails/Certificates/CaCertificates`; if absent, `CertificateDetails/CaCertificates`.
2. **Entry:** each `CaCertificates/Certificate` either has exactly one child `Certificate` whose text is the PEM, or is itself the PEM text. The parser marks every element named `Certificate` as a list, so the child is a one-element list, not a string.

`Type` and the other attributes are ignored. Every entry must hold a certificate, as today (`textOf`). No entry at all fails the step and nothing is stored. Leaf parsing does not change.

Tolerance does not weaken security: `verifyCertificate` (`src/tools/cert/csr.ts`) still checks key, name, validity and every signature up to a trusted root.

**Error text.** When the container or an entry is missing, the message names the expected path (`CertificateDetails/Certificates/CaCertificates`) and lists the child element names found under `CertificateDetails` and `Certificates`. Names only, no content. Without this, a third shape could not be diagnosed, since responses are not logged.

## 4. Impact and compatibility

- Files: `namecheap.ts`, `csr.ts` (section 5), the fixture `test/fixtures/namecheap/getinfo-active.xml`, `test/cert/namecheap.test.ts` and the chain tests.
- No change to stored data, run states, IPC or UI. Rollback is the previous build.
- The stopped run stays at download with its key kept; "Retry step" calls `getInfo` again. No reissue is sent.

## 5. Chain anchor

Today `checkRoot` looks only at the last certificate. A response ending in a cross-signed root whose issuer is not built in (for example USERTrust signed by AAA Certificate Services) would fail although an earlier certificate is already signed by a built-in root. (The developer reports that Electron 45.8.2 has USERTrust and Sectigo R46/E46 but not AAA; not verified here.)

**Rule.** `checkChain` accepts the chain when **any** certificate in it is signed by a built-in root (issuer name and signature) or is itself one (same fingerprint). Unchanged: every certificate must be signed by the next one along the whole chain, and every one must be within its validity period.

This does not weaken trust: the path from the leaf up to the anchor is fully verified, and what follows the anchor adds no trust. `fullchain.pem` is built as today, so a cross-signed certificate is still sent to the hosts.

**Still failing:** an extra certificate that does not link (for example both the self-signed and the cross-signed form of one authority), or an expired cross-signed certificate.

## 6. Tests

- The fixture takes the shape of section 2, including CDATA, the `Type` attribute and two intermediates; its comment names the source and keeps "unverified".
- Old container and direct-text entries are still read.
- No `CaCertificates`, an empty one, and an entry without a certificate: error naming the path; the message contains no certificate text.
- A run that failed at download finishes on "Retry step" without a second reissue request.
- Chain whose last certificate is cross-signed by an unknown root: accepted, and `fullchain.pem` contains it. No certificate anchored in the root list: rejected. A broken link or an expired certificate after the anchor: rejected.
