<!-- BASE START -->

- Research documentation and information with context7 or web search tools before implementing.
- Produce minimal, reusable, and performant code.
- Ensure no repeated code and information that can be reusable.
- Self-documenting code is key, no unnecessary comments. Only use comments for more complex, harder to explain code.

<!-- BASE END -->

<!-- PROJECT START -->

- Always use JSDoc for exposed or public functions in APIs or related.
- Run check/fix command before finishing a task. Fix issues that couldn't be fixed automatically.
- Do not build, or run a dev server. Run the test and check commands.
- Use apenas TypeScript.
- Mantenha o código totalmente type-safe.
- Use Bun por meio do Vite+.
- Todo texto exibido ao usuário deve estar em português.

<!-- PROJECT END -->

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check --fix` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
