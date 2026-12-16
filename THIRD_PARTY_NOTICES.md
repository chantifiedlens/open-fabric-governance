# Third-party notices

Open Fabric Governance is licensed under the [Apache License, Version 2.0](LICENSE).

This repository also contains material that originates from third parties and
is distributed under its own licence terms. Those terms are reproduced below,
as their licences require. They apply only to the material described in each
section and do not change the licence of the rest of the project.

## Microsoft Rayfin "Universal App" project template

The initial project scaffold was generated with the Microsoft Rayfin CLI
(`@microsoft/rayfin-cli` 2.1.0, template `blankapp` / `universal-app`).
Files that originate from that template include, among others:

- the workspace configuration (`package.json`, `tsconfig*.json`, `rayfin/`,
  `rayfin-template.yml`);
- the capability-pack tooling and its tests under `scripts/`;
- the agent guidance under `.agents/`, `AGENTS.md` and `.mcp.json`;
- the authentication, theming and client bootstrap code under
  `packages/frontend/src/` (`main.tsx`, `Root.tsx`, `ErrorFallback.tsx`,
  `components/auth-gate.component.tsx`, `hooks/`, `lib/`, `services/`,
  `test/`) and the frontend build configuration;
- the starting points of `packages/data` and `packages/shared`.

Files that carry a `Copyright (c) Microsoft Corporation` header keep that
header. Where such a header says "See LICENSE file in the project root", it
refers to the MIT licence reproduced here, not to the Apache License in
`LICENSE`. Modifications made by Open Fabric Governance contributors to those
files are licensed under the Apache License, Version 2.0.

The template is provided under the following licence:

```text
Copyright (c) Microsoft Corporation.

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED *AS IS*, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Runtime dependencies

The production frontend bundle includes third-party npm packages. Their licence
notices are generated at build time into
`packages/frontend/dist/THIRD_PARTY_NOTICES.txt` and are shipped with the
built application.

## Trademarks

Microsoft, Microsoft Fabric, Microsoft Purview, Power BI and Microsoft Entra are
trademarks of the Microsoft group of companies. Open Fabric Governance is an
independent community project. It is not affiliated with, sponsored by or
endorsed by Microsoft, and it is not an official Microsoft product.
