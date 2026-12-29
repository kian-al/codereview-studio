# Security policy

## Supported versions

CodeReview Studio is a development prototype. There are no supported production releases or published security maintenance windows. Reports against the public `develop` branch are welcome. Include the exact affected commit.

Use disposable fixtures and simulated credentials. The [security audit](docs/audit/SECURITY-AUDIT.md) and [findings register](docs/audit/FINDINGS-REGISTER.md) describe known risks, including network exposure, local credential storage and missing enforcement of source transmission consent.

## Report privately

1. Open the [repository security page](https://github.com/kian-al/codereview-studio/security). If **Report a vulnerability** is available, use it to create a private report. [GitHub reporting instructions](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately)
2. If the option is unavailable, use a verified private channel agreed with the owner. If you have no such channel, ask for a private reporting route without describing the vulnerability. Keep details out of public issues, discussions and pull requests.
3. Include the affected commit, environment, impact, prerequisites and a minimal reproduction with dummy data. Remove credentials, customer files, personal data and internal network details. If a credential was exposed, revoke or rotate it through its issuer.

## Coordinated disclosure

Maintainers should acknowledge the report privately, confirm scope using isolated fixtures, agree on disclosure timing with the reporter and arrange independent verification of the fix. Publish a sanitized advisory after agreeing on mitigation and disclosure. Include affected versions, corrective steps and credit only with consent.
