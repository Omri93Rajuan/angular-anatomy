# Chrome Web Store release checklist

**Status: alpha package built; real Angular 12, 14–22 fixture matrix passed locally. CI includes an unpacked-extension installation smoke test in headed Chromium/Xvfb. Publishing remains blocked on manual compatibility review and publisher account.**

1. Push the source to a new GitHub repository after reviewing the proposed license and project name. Add branch protection, issues and CI. Ensure every supported version passes, not just synthetic fixtures.
2. Run installation smoke test on a browser that permits unpacked extensions, then manually exercise actual DevTools panel, navigation and large real Angular applications. Test on macOS, Linux, Windows if feasible.
3. Run `npm ci && npm run build`. Upload `dist/angular-anatomy-extension-<version>.zip`; its root contains `manifest.json`, and it is generated deterministically from `extension/` without source fixtures, test data or `node_modules`.
4. Create/sign in to Chrome Web Store Developer Dashboard; complete the current account verification and registration steps: https://chrome.google.com/webstore/devconsole
5. Listing category: Developer Tools. Proposed short description: Explore Angular UI in 3D, injector resolution and reactive signal graphs locally in DevTools. Independent of Google/Angular. Confirm naming/trademark and availability before publication.
6. Provide a hosted privacy policy with publisher contact details, a verified support URL and real screenshots from installed extension running a sample Angular app. The provided preview images are from synthetic contract fixtures, so replace or explicitly label them.
7. Review privacy disclosures, explain the optional visual capture, local processing of potentially sensitive visible text and images, and why inspectedWindow evaluation is necessary, confirm the release package contains no remote-hosted code. Submit to review; approval is not guaranteed.

Developer policy: https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements
