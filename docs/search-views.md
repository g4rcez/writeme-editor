# Search and reusable Views

Search is in the notes picker, opened with `Ctrl/Cmd+K`. The text matching is combined with filter words that you type in the same field: `tag:work`, `type:read-it-later`, `in:projects`, `after:2026-01-31` and `before:2026-01-31`. `sort:name`, `sort:created` and `sort:edited` order the list; they are not filters, so a View does not keep them. `Ctrl/Cmd+Shift+F` searches the text of every note instead, with options for case, whole words and regular expressions.

Search combines the existing text matching with structured filters:

- Tags: every selected tag must be present.
- Note type: one type, or all types.
- Location: database notes, files on disk, or a folder and its descendants. Folder options come from existing note paths. POSIX paths match case exactly (`Research` and `research` remain distinct); Windows drive and backslash UNC folder prefixes ignore case and accept either separator in note paths. These path rules apply to `filePath STARTS_WITH` in both Search and saved queries, including existing Views. Generic title/content text matching stays case-insensitive.
- Updated dates: on or after the first date, through the entire last date, using your local timezone.

Remove a filter word to remove that criterion. A date that does not exist stays in the text, and a reversed range finds nothing.

When the field holds only filter words, the list starts with **Save these filters as a View…**. Choose it, enter a title and confirm. The View preserves every filter through the existing query engine. Free text uses fuzzy matching and ranking that the View query language cannot reproduce, so with text in the field the list says to remove the text first, and the option is not offered. The Views that you saved are listed with `Ctrl/Cmd+;` `f` `v`.

Saved Views stay editable under **Views**, survive reloads, and update when matching notes are added or changed. Dates are saved as fixed UTC instants for the local-day boundaries selected when the View was created. They do not shift if you later change timezone.

Visual Filters keep the query's **ORDER BY** and **LIMIT** while editing or removing conditions. Numeric input such as `1e3` is saved as a supported decimal (`1000`). An incomplete or non-finite numeric value shows an inline error, leaves the last valid results/query intact, and is not saved; correct the value or remove its condition to continue.

Queries such as `GROUP BY noteType` and `FROM notes GROUP BY noteType` infer their grouping and count columns, including after reopening. Saved Note columns apply only to ungrouped note results.

The Views page offers **Add starter Views**:

- **Recently edited**: the 20 most recently updated notes.
- **Reading queue**: Read it later notes, most recently updated first.

Adding starters again creates only missing presets. Edited presets are preserved. Deleted presets stay deleted until you explicitly add them again. Existing notes and Views are never migrated by this action.

Electron's View repository restores `createdAt` and `updatedAt` from SQLite text into Dates before returning Views. Both starters can be reloaded, edited and reopened without changing stored IDs or duplicating edited presets.

Save failures retain the title and criteria so you can retry. View loading failures show **Retry**. The list is moved with the arrow keys and opened with Enter. Escape closes the picker and the title form, and focus goes back to the note you were in.
