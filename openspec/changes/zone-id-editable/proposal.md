## Why

Owner: "Cloudflare zone id cannot be changed: after I paste the correct zone id and save, it immediately goes back to the old wrong one." (translated)

The current rule (change `cert-auto-renew`) keeps the zone id, with the wildcard name, zone name and certificate id, as stored while a run is not finished. A wrong zone id therefore cannot be corrected in the run that fails because of it.

## What Changes

- Saving the configuration stores the entered Cloudflare zone id also while a run is not finished; the run uses it for its following Cloudflare requests.
- The note under the Cloudflare section no longer says the zone id is kept.

## Out of scope

The zone name, wildcard name, certificate id and account references stay as they are during an unfinished run.
