export function computeLineDiff(oldText, newText, maxLines = 120) {
  const oldLines = oldText ? oldText.split(/\r?\n/) : [];
  const newLines = newText ? newText.split(/\r?\n/) : [];
  const isNewFile = oldLines.length === 0;
  const diff = [];
  let added = 0;
  let removed = 0;

  if (isNewFile) {
    for (const line of newLines.slice(0, maxLines)) {
      diff.push({ type: "add", text: `+ ${line}` });
      added += 1;
    }
    if (newLines.length > maxLines) {
      diff.push({ type: "ctx", text: `... (${newLines.length - maxLines} more lines)` });
    }
    return { isNewFile: true, added: newLines.length, removed: 0, lines: diff };
  }

  const maxLen = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < maxLen && diff.length < maxLines; i++) {
    const a = oldLines[i];
    const b = newLines[i];
    if (a === b) {
      diff.push({ type: "ctx", text: `  ${a}` });
    } else {
      if (a !== undefined) {
        diff.push({ type: "del", text: `- ${a}` });
        removed += 1;
      }
      if (b !== undefined) {
        diff.push({ type: "add", text: `+ ${b}` });
        added += 1;
      }
    }
  }

  return { isNewFile: false, added, removed, lines: diff };
}
