# V02: Commands in init.ts

**Track:** Vim, optional. **Depends on:** [V01](V01-vim-app-commands.md). **Size:** M

## Goal

`init.ts` can map keys to app commands, as in a Neovim config:

```ts
vim.keymap.set("normal", "<leader>ff", "<Cmd>notes.find<CR>", { description: "Find notes" });
vim.keymap.set("normal", "<C-l>", "<Cmd>tabs.next<CR>");
```

## Today

- `app/vim/configuration.ts` accepts only key sequences as the result of a mapping.
- The script runs in a worker (`app/vim/scripts/`) and returns plain data. `app/vim/apply-tiptap-configuration.ts` and `app/vim/apply-codemirror-configuration.ts` apply it.
- Store builds can't run `init.ts`, for the reasons in `docs/editor/vim-store-policy.md`.

## Do

1. Accept `<Cmd>id<CR>` as a result, where `id` is a command id from [K01](K01-command-registry.md). Keep the worker's output plain data: no functions cross over.
2. Check ids when saving. An unknown id is an error that names the closest match.
3. Add `vim.command.list()` to the typed API, and complete ids in the settings editor (`app/vim/scripts/configuration-completion.ts`).
4. Show mappings from `init.ts` in the key hints and the list of all keys, marked as yours.
5. Extend the example configuration in `app/vim/configuration.ts` with a few commands.

## Don't

- Don't allow commands with arguments or scripts in the result.
- Don't change what store builds exclude.

## Done when

- The example above works in both editors, after a reload and without one.
- Removing a mapping brings back the default.
- A configuration saved before this task works unchanged.

## Tests

- Unit: `app/vim/configuration.test.ts` and `app/vim/scripts/configuration-completion.test.ts`.
- Browser: `tests/e2e/vim-settings.spec.ts`.
- Profiles: `tests/build-profiles/` still shows store builds without the script runner.
