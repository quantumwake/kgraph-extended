/**
 * lexer — DOT source → tokens with line / column.
 *
 * Ids come in four forms: bare identifiers (ASCII letters, `_`, digits and
 * any non-ASCII character, not starting with a digit), numerals (`-1.5`,
 * `.5`), double-quoted strings (`\"` unescaped, `\\` kept as is, a
 * backslash-newline joins lines) and HTML strings `<…>` with nested angle
 * brackets (inner text kept raw). Comments — `//`, `/* *\/` and lines
 * starting with `#` — are skipped. `+` is emitted as punctuation; the
 * parser joins quoted strings around it.
 */

export class DotParseError extends Error {
    constructor(message: string, readonly line: number, readonly column: number) {
        super(`${message} (line ${line}, column ${column})`);
        this.name = 'DotParseError';
    }
}

export type IdForm = 'bare' | 'number' | 'quoted' | 'html';

export type Token =
    | { kind: 'id'; value: string; form: IdForm; line: number; column: number }
    | { kind: 'punct' | 'edgeop' | 'eof'; value: string; line: number; column: number };

const BARE = /[A-Za-z_\u0080-\u{10FFFF}][A-Za-z0-9_\u0080-\u{10FFFF}]*/uy;
const NUMBER = /-?(?:\.\d+|\d+(?:\.\d*)?)/y;
const PUNCT = '{}[];,=:+';

class Lexer {
    private pos = 0;
    private line = 1;
    private lineStart = 0;
    readonly tokens: Token[] = [];

    constructor(private readonly text: string) {}

    private column(at = this.pos) { return at - this.lineStart + 1; }

    private fail(message: string, line = this.line, column = this.column()): never {
        throw new DotParseError(message, line, column);
    }

    /** Move the cursor forward, counting the newlines passed over. */
    private moveTo(to: number) {
        for (let i = this.pos; i < to; i++) {
            if (this.text.charCodeAt(i) === 10) {
                this.line++;
                this.lineStart = i + 1;
            }
        }
        this.pos = to;
    }

    private push(kind: 'punct' | 'edgeop', value: string) {
        this.tokens.push({ kind, value, line: this.line, column: this.column() });
        this.moveTo(this.pos + value.length);
    }

    private pushId(value: string, form: IdForm, line: number, column: number) {
        this.tokens.push({ kind: 'id', value, form, line, column });
    }

    private atLineStart(): boolean {
        return this.text.slice(this.lineStart, this.pos).trim() === '';
    }

    /** Skip whitespace and comments; false when nothing was skipped. */
    private skipTrivia(): boolean {
        const { text } = this;
        const c = text[this.pos];
        if (/[\s\uFEFF]/.test(c)) {
            this.moveTo(this.pos + 1);
            return true;
        }
        if ((c === '#' && this.atLineStart()) || text.startsWith('//', this.pos)) {
            const end = text.indexOf('\n', this.pos);
            this.moveTo(end < 0 ? text.length : end);
            return true;
        }
        if (text.startsWith('/*', this.pos)) {
            const end = text.indexOf('*/', this.pos + 2);
            if (end < 0) this.fail('Unterminated comment');
            this.moveTo(end + 2);
            return true;
        }
        return false;
    }

    private quoted() {
        const { text } = this;
        const line = this.line;
        const column = this.column();
        let out = '';
        let i = this.pos + 1;
        for (;;) {
            if (i >= text.length) this.fail('Unterminated string', line, column);
            const ch = text[i];
            if (ch === '"') break;
            if (ch === '\\') {
                const next = text[i + 1];
                if (next === '"') { out += '"'; i += 2; continue; }
                if (next === '\\') { out += '\\\\'; i += 2; continue; }
                if (next === '\n') { i += 2; continue; }
                if (next === '\r' && text[i + 2] === '\n') { i += 3; continue; }
            }
            out += ch;
            i++;
        }
        this.moveTo(i + 1);
        this.pushId(out, 'quoted', line, column);
    }

    private html() {
        const { text } = this;
        const line = this.line;
        const column = this.column();
        let depth = 0;
        let i = this.pos;
        do {
            if (i >= text.length) this.fail('Unterminated HTML string', line, column);
            if (text[i] === '<') depth++;
            else if (text[i] === '>') depth--;
            i++;
        } while (depth > 0);
        const value = text.slice(this.pos + 1, i - 1);
        this.moveTo(i);
        this.pushId(value, 'html', line, column);
    }

    private sticky(re: RegExp, form: IdForm): boolean {
        re.lastIndex = this.pos;
        const m = re.exec(this.text);
        if (!m) return false;
        this.pushId(m[0], form, this.line, this.column());
        this.moveTo(this.pos + m[0].length);
        return true;
    }

    run(): Token[] {
        const { text } = this;
        while (this.pos < text.length) {
            if (this.skipTrivia()) continue;
            const c = text[this.pos];
            const next = text[this.pos + 1];
            if (c === '"') this.quoted();
            else if (c === '<') this.html();
            else if (c === '-' && (next === '>' || next === '-')) this.push('edgeop', c + next);
            else if (PUNCT.includes(c)) this.push('punct', c);
            else if (!this.sticky(NUMBER, 'number') && !this.sticky(BARE, 'bare')) {
                this.fail(`Unexpected character "${c}"`);
            }
        }
        this.tokens.push({ kind: 'eof', value: '', line: this.line, column: this.column() });
        return this.tokens;
    }
}

/** Tokenize DOT source; throws `DotParseError` on bad input. */
export function tokenize(text: string): Token[] {
    return new Lexer(text).run();
}
