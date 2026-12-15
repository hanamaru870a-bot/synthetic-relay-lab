# Synthetic read relay lab

Offline, synthetic-only security test candidate. This repository does not contain a deployed application, actual Google project identifiers, credentials, personal information, or live service URLs. All sample identifiers and keys in the tests are fictitious. The receiver and live sender are disabled; no live workflow or secret configuration is included.

## Run the offline regression

Node.js 22 or newer; no dependencies or credentials required.

```sh
node --test relay.test.cjs review-fixes.test.cjs transport.test.cjs one-shot.test.cjs
```

The GitHub workflow runs this offline regression only. Do not enable the receiver or sender, add secrets, or deploy a live endpoint based on this repository alone. Any live integration requires a separately reviewed fixed commit, isolated credentials, protected environment, protected one-use receipt tag, and explicit authorization. The tests do not establish real API behavior, live authorization, or production suitability.
