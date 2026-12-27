## Why

Owner, real run on 2026-12-26: `[download] response lacks element CertificateDetails/CaCertificates`. The download step cannot finish.

The parser expects `CaCertificates` directly under `CertificateDetails`. That shape was an assumption (the test fixture says so, open item U2). A third-party Go client (`github.com/xiefulaithu/go-namecheap`) puts `CaCertificates` inside `CertificateDetails/Certificates`, with each entry holding its own `Certificate` child. Namecheap's documentation page could not be read, so no real response has been checked.

## What Changes

The download step reads the intermediate certificates from the place Namecheap returns them.

## Out of scope

Any other parsing, step or screen. The chain trust check is changed so that the downloaded chain can be accepted (developer finding, architect ruling).
