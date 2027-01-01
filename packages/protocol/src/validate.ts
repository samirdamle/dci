import { PROTOCOL_VERSION, type DciEvent, type DciRequest } from './types';

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; issues: string[] };

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isString = (x: unknown): x is string => typeof x === 'string';

const isNonNegativeInteger = (x: unknown): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0;
const isNonNegNum = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0;
const isNonEmptyStr = (x: unknown): x is string => isString(x) && x.length > 0;
const isStrArr = (x: unknown): x is string[] => Array.isArray(x) && x.every(isString);
const isNumTuple = (x: unknown, len: number): x is number[] =>
  Array.isArray(x) &&
  x.length === len &&
  x.every((v) => typeof v === 'number' && Number.isFinite(v));

const INK_KINDS = new Set(['circle', 'lasso', 'arrow', 'line', 'underline', 'freehand']);
const PTR_KINDS = new Set(['dwell', 'select', 'deselect']);
const SNAP_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);

function checkArr(
  v: unknown,
  path: string,
  issues: string[],
  fn: (item: Record<string, unknown>, p: string) => void,
) {
  if (!Array.isArray(v)) return issues.push(`${path} must be an array`);
  v.forEach((item, i) => {
    const p = `${path}[${i}]`;
    if (!isObject(item)) issues.push(`${p} must be an object`);
    else fn(item, p);
  });
}

function checkRange(
  start: unknown,
  end: unknown,
  sk: string,
  ek: string,
  p: string,
  issues: string[],
  endOptional = false,
) {
  const sOk = isNonNegNum(start);
  if (!sOk) issues.push(`${p}.${sk} must be a finite number ≥ 0`);
  if (endOptional && end === undefined) return;
  if (!isNonNegNum(end) || (sOk && end < start))
    issues.push(`${p}.${ek} must be a finite number ≥ ${sk}`);
}

const err = (issues: string[], cond: boolean, msg: string) => {
  if (!cond) issues.push(msg);
};

function narrationIssues(n: unknown, contextLen: number | null, issues: string[]) {
  const push = (cond: boolean, msg: string) => err(issues, cond, msg);
  if (!isObject(n)) return issues.push('narration must be an object');
  push(n.version === 1, 'narration.version must be 1');
  push(isNonNegNum(n.durationMs), 'narration.durationMs must be a finite number ≥ 0');
  push(isNonEmptyStr(n.language), 'narration.language must be a non-empty string');
  push(isNonEmptyStr(n.sttProvider), 'narration.sttProvider must be a non-empty string');
  push(
    isNumTuple(n.alignWindowMs, 2) && n.alignWindowMs[0]! >= 0 && n.alignWindowMs[1]! >= 0,
    'narration.alignWindowMs must be [number, number] ≥ 0',
  );
  const nonEmpty = (v: unknown, p: string) =>
    push(isNonEmptyStr(v), `${p} must be a non-empty string`);
  const optStrArr = (v: unknown, p: string) =>
    push(v === undefined || isStrArr(v), `${p} must be an array of strings`);
  const optStr = (v: unknown, p: string) =>
    push(v === undefined || isString(v), `${p} must be a string`);

  checkArr(n.nodes, 'narration.nodes', issues, (node, p) => {
    nonEmpty(node.ref, `${p}.ref`);
    push(
      isNonNegativeInteger(node.contextIndex) &&
        (contextLen === null || node.contextIndex < contextLen),
      `${p}.contextIndex must be an integer within context bounds`,
    );
    push(node.rect === undefined || isNumTuple(node.rect, 4), `${p}.rect must be 4 finite numbers`);
  });

  checkArr(n.words, 'narration.words', issues, (w, p) => {
    push(isString(w.text), `${p}.text must be a string`);
    checkRange(w.startMs, w.endMs, 'startMs', 'endMs', p, issues);
    push(
      w.confidence === undefined || (isNonNegNum(w.confidence) && w.confidence <= 1),
      `${p}.confidence must be a number in [0, 1]`,
    );
    optStrArr(w.refs, `${p}.refs`);
    optStrArr(w.markIds, `${p}.markIds`);
  });

  checkArr(n.pointer, 'narration.pointer', issues, (ev, p) => {
    push(
      isString(ev.kind) && PTR_KINDS.has(ev.kind),
      `${p}.kind must be 'dwell', 'select' or 'deselect'`,
    );
    checkRange(ev.timeMs, ev.endMs, 'timeMs', 'endMs', p, issues, true);
    nonEmpty(ev.ref, `${p}.ref`);
  });

  checkArr(n.marks, 'narration.marks', issues, (m, p) => {
    nonEmpty(m.id, `${p}.id`);
    push(isString(m.kind) && INK_KINDS.has(m.kind), `${p}.kind is invalid`);
    checkRange(m.startMs, m.endMs, 'startMs', 'endMs', p, issues);
    push(
      Array.isArray(m.points) && m.points.every((pt) => isNumTuple(pt, 2)),
      `${p}.points must be an array of [number, number]`,
    );
    push(isNumTuple(m.bbox, 4), `${p}.bbox must be 4 finite numbers`);
    optStrArr(m.refs, `${p}.refs`);
    optStr(m.fromRef, `${p}.fromRef`);
    optStr(m.toRef, `${p}.toRef`);
  });

  if (n.snapshots !== undefined) {
    checkArr(n.snapshots, 'narration.snapshots', issues, (s, p) => {
      nonEmpty(s.id, `${p}.id`);
      push(isNonNegNum(s.timeMs), `${p}.timeMs must be a finite number ≥ 0`);
      push(isString(s.mimeType) && SNAP_MIMES.has(s.mimeType), `${p}.mimeType is invalid`);
      nonEmpty(s.data, `${p}.data`);
      for (const dim of ['width', 'height'] as const) {
        const v = s[dim];
        push(
          typeof v === 'number' && Number.isFinite(v) && v > 0,
          `${p}.${dim} must be a finite number > 0`,
        );
      }
      push(
        s.source === 'dom' || s.source === 'wireframe',
        `${p}.source must be 'dom' or 'wireframe'`,
      );
      push(isNonNegativeInteger(s.redactedCount), `${p}.redactedCount must be an integer ≥ 0`);
    });
  }
}

function endpointIssues(endpoint: unknown, name: string, issues: string[]) {
  if (!isObject(endpoint)) return issues.push(`${name} must be an object`);
  if (!isString(endpoint.path)) issues.push(`${name}.path must be a string`);
  if (!isNonNegativeInteger(endpoint.offset)) issues.push(`${name}.offset must be an integer ≥ 0`);
}

/** A `source: 'text'` node must carry a well-formed `text` object. */
function textIssues(node: Record<string, unknown>, i: number, issues: string[]) {
  const text = node.text;
  if (!isObject(text)) return issues.push(`context[${i}].text must be an object`);
  if (!isString(text.excerpt)) issues.push(`context[${i}].text.excerpt must be a string`);
  if (typeof text.truncated !== 'boolean')
    issues.push(`context[${i}].text.truncated must be a boolean`);
  endpointIssues(text.start, `context[${i}].text.start`, issues);
  endpointIssues(text.end, `context[${i}].text.end`, issues);
}

function contextIssues(context: unknown, issues: string[]) {
  if (!Array.isArray(context)) {
    issues.push('context must be an array');
    return;
  }
  context.forEach((node, i) => {
    if (!isObject(node)) return issues.push(`context[${i}] must be an object`);
    if (!isObject(node.data)) issues.push(`context[${i}].data must be an object`);
    if (node.source !== 'annotated' && node.source !== 'fallback' && node.source !== 'text') {
      issues.push(`context[${i}].source must be 'annotated', 'fallback' or 'text'`);
    }
    if (node.source === 'text') textIssues(node, i, issues);
    for (const key of ['id', 'type', 'label', 'marker'] as const) {
      if (node[key] !== undefined && !isString(node[key])) {
        issues.push(`context[${i}].${key} must be a string`);
      }
    }
    if (node.ancestors !== undefined && !Array.isArray(node.ancestors)) {
      issues.push(`context[${i}].ancestors must be an array`);
    }
  });
}

/**
 * Check a parsed request body. Unknown extra fields are allowed (additive
 * changes within a version); the version itself is checked by the caller.
 */
export function validateRequest(x: unknown): ValidationResult<DciRequest> {
  const issues: string[] = [];
  if (!isObject(x)) return { ok: false, issues: ['request must be a JSON object'] };
  if (typeof x.v !== 'number' || !Number.isInteger(x.v)) issues.push('v must be an integer');
  if (!isString(x.sessionId) || !x.sessionId) issues.push('sessionId must be a non-empty string');
  if (!isString(x.prompt)) issues.push('prompt must be a string');
  if (x.action !== undefined && !isString(x.action)) issues.push('action must be a string');
  contextIssues(x.context, issues);
  if (x.narration !== undefined) {
    narrationIssues(x.narration, Array.isArray(x.context) ? x.context.length : null, issues);
  }
  if (!isObject(x.page) || !isString(x.page.url) || !isString(x.page.title)) {
    issues.push('page must be { url: string, title: string }');
  }
  return issues.length ? { ok: false, issues } : { ok: true, value: x as unknown as DciRequest };
}

export const isDciRequest = (x: unknown): x is DciRequest => validateRequest(x).ok;

/** Whether a request's major version is one this code understands. */
export const isSupportedVersion = (v: number): boolean => v === PROTOCOL_VERSION;

/**
 * Build a typed event from a type and a payload, or `null` when the type is
 * unknown or the payload doesn't match (forward compatibility: skip it).
 */
export function toEvent(type: string, data: unknown): DciEvent | null {
  const d = isObject(data) ? data : {};
  switch (type) {
    case 'text-delta':
      return isString(d.text) ? { type, text: d.text } : null;
    case 'tool-start':
      if (!isString(d.id) || !isString(d.name)) return null;
      return { type, id: d.id, name: d.name, ...(isString(d.label) ? { label: d.label } : {}) };
    case 'tool-end':
      if (!isString(d.id) || typeof d.ok !== 'boolean') return null;
      return { type, id: d.id, ok: d.ok, ...(isString(d.label) ? { label: d.label } : {}) };
    case 'client-action':
      if (!isString(d.name)) return null;
      return { type, name: d.name, args: isObject(d.args) ? d.args : {} };
    case 'error':
      if (!isString(d.message)) return null;
      return { type, message: d.message, ...(isString(d.code) ? { code: d.code } : {}) };
    case 'done':
      return { type };
    default:
      return type.startsWith('x-') ? { ...d, type: type as `x-${string}` } : null;
  }
}
