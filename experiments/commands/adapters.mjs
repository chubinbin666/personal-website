// Synthetic fixtures only. A destination without a fixture is never invented.
export const notes = {
  label: '笔记',
  destination: '学习 / 个人笔记',
  match: /^(?:帮我)?(?:新增|记录|写|记|创建)?(?:一篇|一条|个)?笔记[：:，\s]*(.+)$/s,
  build(text) {
    const [first, ...rest] = text.split(/\n|[：:]/)
    return { title: first.trim().slice(0, 40), body: rest.join('\n').trim() || text }
  }
}

export const travel = {
  label: '旅行',
  destination: '河南 / 洛阳 / 老君山',
  match: /^(?!.*(?:删除|取消|不要)).*老君山.*(?:攻略|路线)/,
  build() {
    return {
      title: '老君山 · 一日游草稿',
      body: [
        '路线示意 · 非实测地图，不能导航',
        '入口 → 中天门 → 十里画屏 → 金顶道观群 → 返程',
        '出发前｜核对当日索道运行公告与末班下行时间。',
        '中天门｜根据体力、天气和剩余时间决定是否继续上行。',
        '十里画屏｜观赏峰林地貌，留意步道开放情况。',
        '金顶道观群｜观赏建筑群，预留足够下山时间。',
        '返程｜以现场开放路线为准，遇天气变化优先下撤。',
        '待核实｜官方图件、交通、票价、分段耗时与开放时间。'
      ].join('\n\n')
    }
  }
}

export const registry = { notes, travel }
