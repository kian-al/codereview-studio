# Explore a sample review

Open the [browser demo](installation.md) and check the **Demo Mode** indicator. Projects, provider responses, findings and costs are simulated. Keep real credentials and private code out of the prototype. Reloading the demo restores sample review data. Browser preferences such as theme and pane layout can persist.

## Find a change

1. Open **Review Inbox**. Search by title, number, author or branch. Narrow the results by project, Git provider, review status or severity.
2. Select a request title or **Open**. Use **Review History** to inspect past sample runs.
3. In **Review Workspace**, select **Files Changed**. The file tree filters by path. Select a file to see the diff in the center and the findings inspector on the right.
4. Switch between **Unified** and **Split**. Use the plus and minus markers and line numbers to interpret additions and removals.

## Inspect evidence

Select a finding in the inspector to jump to its file and line. Compare the explanation, severity, confidence and source evidence with the displayed code. Review the proposed fix in context. A confidence score alone cannot establish correctness.

Use **Accept** or **Dismiss** to change the sample status. Enable **Show resolved** and select **Reopen** to restore an open finding. On a commentable line, use the comment icon to add a local note. **Run AI Review** runs a simulation in demo mode.

## Explore context

- **Projects** shows repository details. The header selector changes the active project.
- **Project Intelligence** shows sample knowledge and a dependency graph. Choose a module to inspect its relationships.
- **Project Rules** displays enabled rules and the assembled prompt. **Security Center** groups findings by category and severity.
- **Settings** includes appearance, provider and review preferences. Provider connection checks are simulated.

## Keyboard controls

| Shortcut | Action |
| --- | --- |
| Ctrl+K or Cmd+K | Open the command palette |
| `[` | Toggle navigation |
| `]` | Toggle the findings inspector in the workspace |
| U or S | Switch to unified or split diff |
| `?` | Show keyboard shortcuts |
| Esc | Close a dialog or the palette |

If a narrow window clips table columns, widen the window or collapse the navigation and use the inspector. The [known findings](../audit/FINDINGS-REGISTER.md) explain why this prototype is limited to sample data.
