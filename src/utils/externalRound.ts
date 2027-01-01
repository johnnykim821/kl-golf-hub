export type ExternalDraft = {
  course: string;
  time: string;
  tee: '1' | '10';
  players: string[];
};

const TIME_24H_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function externalProblem(
  draft: ExternalDraft,
  options: string[],
  members: string[],
): string {
  if (draft.course === '') {
    return '';
  }

  if (!options.includes(draft.course)) {
    return '请选择有效外场';
  }

  if (!draft.time) {
    return '请填写开球时间';
  }

  if (!TIME_24H_RE.test(draft.time)) {
    return '开球时间须为24小时制HH:mm';
  }

  if (draft.tee !== '1' && draft.tee !== '10') {
    return '发球台仅支持1号洞或10号洞';
  }

  if (!Array.isArray(draft.players) || draft.players.length < 1) {
    return '请至少选择1位参与球友';
  }

  if (draft.players.length > 4) {
    return '参与球友最多选择4位';
  }

  const memberSet = new Set(members);
  const seen = new Set<string>();

  for (const player of draft.players) {
    if (!player || !memberSet.has(player)) {
      return '参与球友名单无效';
    }
    if (seen.has(player)) {
      return '参与球友不能重复';
    }
    seen.add(player);
  }

  return '';
}
