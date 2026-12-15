# Synthetic read relay lab

Synthetic-only security test candidate. No actual Google project identifiers, credentials, personal information, live service URLs or financial data are included. Test identifiers and keys are fictitious. Live execution remains disabled by default.

## Offline regression

Node.js 22 or newer; no dependencies or credentials required.

```sh
node --test relay.test.cjs review-fixes.test.cjs transport.test.cjs one-shot.test.cjs approved-entry.test.cjs
```

The offline workflow uses read-only repository access and runs all 117 tests without live relay requests. The separate approved-read workflow is a guarded candidate: manual dispatch on the designated branch, protected environment, owner approval, external commit pinning, one-use receipt, and isolated credentials are required. No actual credentials or enable flag are set by this code. Do not enable or deploy until the reviewed commit and effective protection settings, scope, costs, and cleanup have been verified and authorized. Mock tests do not establish live API behavior or production suitability.
