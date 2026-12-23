// 内容比較は JSON.stringify で行う。キーの並びに依存するため、並びが変わると「変更あり」と判定されるが、再描画が余分に起きるだけで表示は誤らない。
// 予算側（useBudgetAllowanceState）は項目ごとに比較するが、運動記録は項目が多く追加されやすいため全体比較にした。
/** 内容が同じなら前の参照を返し、再描画を省く */
export const keepIfSameJson = <T>(prev: T, next: T): T =>
  JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
