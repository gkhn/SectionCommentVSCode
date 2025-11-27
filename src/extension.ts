import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

// Letter patterns: char -> array of 7 rows
const letters: Map<string, string[]> = new Map();

// Map special filenames to characters
const specialChars: Record<string, string> = {
  '_dash': '-',
  '_plus': '+',
  '_equals': '=',
  '_underscore': '_',
  '_lparen': '(',
  '_rparen': ')',
  '_lbracket': '[',
  '_rbracket': ']',
  '_lbrace': '{',
  '_rbrace': '}',
  '_pipe': '|',
  '_exclaim': '!',
  '_question': '?',
  '_comma': ',',
  '_dot': '.',
  '_colon': ':',
  '_semicolon': ';',
  '_quote': "'",
  '_dquote': '"',
  '_at': '@',
  '_hash': '#',
  '_dollar': '$',
  '_percent': '%',
  '_caret': '^',
  '_amp': '&',
  '_star': '*',
  '_backtick': '`',
  '_tilde': '~',
};

function loadAlphabet(context: vscode.ExtensionContext) {
  letters.clear();
  
  const alphabetPath = path.join(context.extensionPath, 'alphabet');
  
  if (!fs.existsSync(alphabetPath)) {
    return;
  }
  
  const files = fs.readdirSync(alphabetPath);
  
  for (const file of files) {
    if (!file.endsWith('.txt')) continue;
    
    const name = file.slice(0, -4);
    let char: string;
    
    if (name in specialChars) {
      char = specialChars[name];
    } else if (name.length === 1) {
      char = name;
    } else {
      continue;
    }
    
    const content = fs.readFileSync(path.join(alphabetPath, file), 'utf-8');
    const lines = content.split('\n').slice(0, 7);
    
    // Pad to 7 lines if needed
    while (lines.length < 7) {
      lines.push('');
    }
    
    letters.set(char, lines);
  }
}

function getCommentMarkers(languageId: string): { style: 'line' | 'block'; start: string; end?: string } {
  // Common language comment styles
  const lineComments: Record<string, string> = {
    'python': '# ',
    'ruby': '# ',
    'perl': '# ',
    'shellscript': '# ',
    'bash': '# ',
    'powershell': '# ',
    'r': '# ',
    'yaml': '# ',
    'dockerfile': '# ',
    'makefile': '# ',
    'coffeescript': '# ',
  };
  
  const blockComments: Record<string, [string, string]> = {
    'javascript': ['/*', '*/'],
    'typescript': ['/*', '*/'],
    'javascriptreact': ['/*', '*/'],
    'typescriptreact': ['/*', '*/'],
    'c': ['/*', '*/'],
    'cpp': ['/*', '*/'],
    'csharp': ['/*', '*/'],
    'java': ['/*', '*/'],
    'go': ['/*', '*/'],
    'rust': ['/*', '*/'],
    'swift': ['/*', '*/'],
    'kotlin': ['/*', '*/'],
    'scala': ['/*', '*/'],
    'php': ['/*', '*/'],
    'css': ['/*', '*/'],
    'scss': ['/*', '*/'],
    'less': ['/*', '*/'],
    'sql': ['/*', '*/'],
    'json': ['/*', '*/'],
    'jsonc': ['/*', '*/'],
    'html': ['<!--', '-->'],
    'xml': ['<!--', '-->'],
    'vue': ['<!--', '-->'],
    'svelte': ['<!--', '-->'],
    'lua': ['--[[', ']]'],
    'haskell': ['{-', '-}'],
    'ocaml': ['(*', '*)'],
    'fsharp': ['(*', '*)'],
  };
  
  if (languageId in lineComments) {
    return { style: 'line', start: lineComments[languageId] };
  }
  
  if (languageId in blockComments) {
    const [start, end] = blockComments[languageId];
    return { style: 'block', start, end };
  }
  
  // Default to C-style block comments
  return { style: 'block', start: '/*', end: '*/' };
}

function generateAscii(text: string, fillChar: string, spacing: number, spaceSize: number): string {
  const spaceWidth = Math.max(1, spaceSize - spacing * 2);
  const spacePattern = Array(7).fill(' '.repeat(spaceWidth));
  
  const lines: string[] = [];
  const spacer = ' '.repeat(spacing);
  
  for (let row = 0; row < 7; row++) {
    const parts: string[] = [];
    
    for (const char of text.toLowerCase()) {
      let pattern: string[];
      
      if (char === ' ') {
        pattern = spacePattern;
      } else if (letters.has(char)) {
        pattern = letters.get(char)!;
      } else {
        continue;
      }
      
      const rowText = pattern[row] || '';
      parts.push(rowText.replace(/#/g, fillChar));
    }
    
    lines.push(parts.join(spacer));
  }
  
  return lines.join('\n');
}

export function activate(context: vscode.ExtensionContext) {
  // Load alphabet on activation
  loadAlphabet(context);
  
  // Watch for changes in alphabet folder
  const alphabetPath = path.join(context.extensionPath, 'alphabet');
  if (fs.existsSync(alphabetPath)) {
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(alphabetPath, '*.txt')
    );
    watcher.onDidChange(() => loadAlphabet(context));
    watcher.onDidCreate(() => loadAlphabet(context));
    watcher.onDidDelete(() => loadAlphabet(context));
    context.subscriptions.push(watcher);
  }
  
  const command = vscode.commands.registerCommand('sectionComment.insert', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showErrorMessage('No active editor');
      return;
    }
    
    const text = await vscode.window.showInputBox({
      prompt: 'Enter section name',
      placeHolder: 'Section name...'
    });
    
    if (!text) return;
    
    // Get settings
    const config = vscode.workspace.getConfiguration('sectionComment');
    const fillChar = config.get<string>('fillChar', '#');
    const spacing = Math.max(1, config.get<number>('letterSpacing', 1));
    const spaceSize = config.get<number>('spaceSize', 4);
    const preferLine = config.get<boolean>('preferLineComments', false);
    
    // Get comment style
    let { style, start, end } = getCommentMarkers(editor.document.languageId);
    
    // Override if prefer line comments
    if (preferLine && style === 'block') {
      const lineStyle = getLineComment(editor.document.languageId);
      if (lineStyle) {
        style = 'line';
        start = lineStyle;
        end = undefined;
      }
    }
    
    // Generate ASCII art
    const ascii = generateAscii(text, fillChar, spacing, spaceSize);
    
    // Wrap in comments
    let result: string;
    if (style === 'block' && end) {
      result = `${start}\n${ascii}\n${end}`;
    } else {
      result = ascii.split('\n').map(line => start + line).join('\n');
    }
    
    // Insert at cursor
    await editor.edit((editBuilder: vscode.TextEditorEdit) => {
      editBuilder.insert(editor.selection.active, result);
    });
  });
  
  context.subscriptions.push(command);
}

function getLineComment(languageId: string): string | null {
  const lineComments: Record<string, string> = {
    'javascript': '// ',
    'typescript': '// ',
    'javascriptreact': '// ',
    'typescriptreact': '// ',
    'c': '// ',
    'cpp': '// ',
    'csharp': '// ',
    'java': '// ',
    'go': '// ',
    'rust': '// ',
    'swift': '// ',
    'kotlin': '// ',
    'scala': '// ',
    'php': '// ',
    'python': '# ',
    'ruby': '# ',
    'perl': '# ',
    'shellscript': '# ',
    'bash': '# ',
    'powershell': '# ',
    'r': '# ',
    'yaml': '# ',
    'dockerfile': '# ',
    'makefile': '# ',
    'lua': '-- ',
    'haskell': '-- ',
    'sql': '-- ',
  };
  
  return lineComments[languageId] || null;
}

export function deactivate() {}

