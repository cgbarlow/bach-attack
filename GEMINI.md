# BACH ATTACK! — Workspace Workflow Rules

After every code or UI change in this repository, always complete all of the following steps in order before finishing:

1. **Usability & Browser Testing**
   - Verify UI/layout/input behavior in headless Chrome (`CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"`) across relevant form factors (desktop, portrait mobile, landscape mobile) with zero console or page errors.
   - Run `node source/tools/smoke.mjs` from `source/` when browser-testing gameplay.

2. **Vulnerability & Safety Audit**
   - Review all modified code for XSS/DOM injection (prefer `textContent` over `innerHTML` for dynamic strings), unhandled promise rejections, unsafe storage/URL parsing, and browser permission/gesture requirements.

3. **Performance Testing & Code Optimisation**
   - Check for redundant DOM queries, unnecessary resize/render-target reallocations, and per-frame allocations.
   - Run headless simulation checks (`node source/tools/soak.mjs`, `node source/tools/balance.mjs 4207 --shoot`, and `node source/tools/stucktest.mjs`) to verify zero NaNs, no characters getting stuck on walls/roofs or escaping arena bounds, clean exits, and stable simulation behavior.

4. **Build**
   - Build the single-file bundle (`node source/build.mjs`) and copy `source/dist/index.html` to `index.html` (staying within the 2 MB budget; on Windows PowerShell, use `npm.cmd` rather than `npm`).

5. **Commit & Push**
   - Verify `git status` so ignored build artifacts (`node_modules/`, `dist/`, `shots/`) are not committed, commit all intended changes cleanly, and always `git push origin main` after committing.
