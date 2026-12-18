<template>
  <div class="archive-view">
    <!-- ==================== 数据总览 ==================== -->
    <template v-if="view === 'overview'">
      <div class="archive-head">
        <div class="archive-head__text">
          <p class="archive-title">数据总览</p>
          <p class="archive-desc">外部平台数据：上传截图自动识别，或手动填写 · 总览为全平台合计</p>
        </div>
        <div class="archive-head__ops">
          <button class="btn btn--ghost" @click="openManual">手动填写</button>
          <button class="btn btn--primary" @click="uploadShow = true">上传截图识别</button>
        </div>
      </div>

      <!-- 平台页签 + 时间范围 -->
      <div class="archive-tabs">
        <div class="tabs">
          <span v-for="t in tabs" :key="t.value" class="tab" :class="{ active: tab === t.value }" @click="switchTab(t.value)">{{ t.label }}</span>
        </div>
        <select class="range-select" v-model="range" v-show="tab !== 'local'" @change="renderChart">
          <option :value="30">近 30 天</option>
          <option :value="90">近 90 天</option>
          <option :value="0">全部</option>
        </select>
      </div>

      <!-- 本平台：系统实时统计 -->
      <div class="archive-card" v-if="tab === 'local'">
        <div class="stat-cards">
          <div class="stat-card">
            <p class="stat-card__num">{{ fmt(localStat.followers) }}</p>
            <p class="stat-card__label">粉丝数</p>
          </div>
          <div class="stat-card">
            <p class="stat-card__num">{{ fmt(localStat.likes_favorites) }}</p>
            <p class="stat-card__label">获赞与收藏</p>
          </div>
          <div class="stat-card">
            <p class="stat-card__num">{{ fmt(localStat.notes_count) }}</p>
            <p class="stat-card__label">笔记数</p>
          </div>
        </div>
        <p class="archive-tip">来源：系统统计 · {{ localStat.archive_date || '今天' }} 实时数据，本平台数据无需手动记录</p>
      </div>

      <!-- 总览 / 单平台：数字卡 + 趋势图 -->
      <template v-else>
        <div class="archive-card">
          <div class="stat-cards">
            <div class="stat-card">
              <p class="stat-card__num">{{ fmt(currentStats.followers) }}</p>
              <p class="stat-card__label">粉丝数</p>
            </div>
            <div class="stat-card">
              <p class="stat-card__num">{{ fmt(currentStats.likes_favorites) }}</p>
              <p class="stat-card__label">获赞与收藏</p>
            </div>
            <div class="stat-card">
              <p class="stat-card__num">{{ fmt(currentStats.notes_count) }}</p>
              <p class="stat-card__label">笔记数</p>
            </div>
          </div>
          <p class="archive-tip">{{ tab === 'overview' ? '各平台最新一条记录合计' : '该平台最新一条记录' }}</p>
        </div>

        <div class="archive-card">
          <p class="card-title">数据趋势</p>
          <div ref="chartRef" class="chart" v-show="chartList.length >= 2"></div>
          <div class="empty" v-show="chartList.length < 2">
            <yk-empty description="该范围内记录不足 2 条，无法生成趋势图" type="secondary"></yk-empty>
          </div>
        </div>

        <!-- 2026-12-15 张总验收：对齐设计稿 12 画板三图型，总览页签加挂柱状图+饼图 -->
        <div class="chart-cols" v-if="tab === 'overview'">
          <div class="archive-card chart-cols__item">
            <p class="card-title">各平台数据对比</p>
            <div ref="barChartRef" class="chart chart--half" v-show="platformCompare.hasData"></div>
            <div class="empty" v-show="!platformCompare.hasData">
              <yk-empty description="还没有各平台数据，先上传截图或手动填写" type="secondary"></yk-empty>
            </div>
          </div>
          <div class="archive-card chart-cols__item">
            <p class="card-title">粉丝数平台占比</p>
            <div ref="pieChartRef" class="chart chart--half" v-show="platformCompare.hasData"></div>
            <div class="empty" v-show="!platformCompare.hasData">
              <yk-empty description="还没有各平台数据，先上传截图或手动填写" type="secondary"></yk-empty>
            </div>
          </div>
        </div>
      </template>

      <!-- 数据管理入口 -->
      <div class="manage-entry" @click="openManage">
        <div>
          <p class="manage-entry__title">数据管理</p>
          <p class="manage-entry__desc">查看、搜索、编辑和删除已入库的历史记录</p>
        </div>
        <span class="manage-entry__arrow">→</span>
      </div>
    </template>

    <!-- ==================== 数据管理子页 ==================== -->
    <template v-else>
      <div class="manage-head">
        <button class="back-btn" @click="view = 'overview'">← 返回数据总览</button>
        <span class="manage-head__count">共 {{ total }} 条记录</span>
      </div>

      <div class="manage-bar">
        <div class="chips">
          <button v-for="c in manageChips" :key="c.label" class="chip" :class="{ active: managePlatform === c.value }" @click="switchManagePlatform(c.value)">{{ c.label }}</button>
        </div>
        <div class="manage-bar__right">
          <button class="btn btn--primary btn--add" v-show="managePlatform !== 'local'" @click="openManual">＋ 新增记录</button>
          <input class="search-input" v-model="search" placeholder="搜索日期或平台" @input="onSearch" />
          <select class="range-select" v-model="manageRange" @change="getManageList(1)">
            <option :value="90">近 90 天</option>
            <option :value="30">近 30 天</option>
            <option :value="0">全部</option>
          </select>
        </div>
      </div>

      <div class="archive-card">
        <div class="rec-table" v-show="managePlatform !== 'local'">
          <div class="rec-thead">
            <span class="c-date">统计日期</span>
            <span class="c-platform">平台</span>
            <span class="c-num">粉丝数</span>
            <span class="c-num">获赞与收藏</span>
            <span class="c-num">笔记数</span>
            <span class="c-source">来源</span>
            <span class="c-ops">操作</span>
          </div>
          <div class="rec-row" v-for="a in manageList" :key="a.id">
            <span class="c-date">{{ a.archive_date }}</span>
            <span class="c-platform">{{ platformLabel(a.platform) }}</span>
            <span class="c-num">{{ fmt(a.followers) }}</span>
            <span class="c-num">{{ fmt(a.likes_favorites) }}</span>
            <span class="c-num">{{ fmt(a.notes_count) }}</span>
            <span class="c-source">
              <span class="source-pill" :class="{ 'source-pill--draft': a.confirmed !== 1 }">{{ sourceText(a) }}</span>
            </span>
            <span class="c-ops">
              <button class="op op--edit" @click="openEdit(a)">编辑</button>
              <button class="op" v-if="a.confirmed !== 1" @click="confirmRec(a)">确认</button>
              <yk-popconfirm content="确定删除这条记录吗？" @confirm="removeRec(a.id)">
                <button class="op op--danger">删除</button>
              </yk-popconfirm>
            </span>
          </div>
          <div class="empty" v-show="manageList.length === 0">
            <yk-empty description="没有符合条件的记录" type="secondary"></yk-empty>
          </div>
          <div class="pagination" v-show="total / pageSize > 1">
            <yk-pagination :total="total" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
          </div>
        </div>
        <div class="empty" v-show="managePlatform === 'local'">
          <yk-empty description="本平台数据为系统实时统计，无需手动记录" type="secondary"></yk-empty>
        </div>
      </div>
    </template>

    <!-- ==================== 12a 上传截图识别弹窗 ==================== -->
    <!-- 2026-12-15 第八轮：弹窗收窄（size=s）+ 拖拽区样式与图片管理上传弹窗对齐 -->
    <yk-modal v-model="uploadShow" title="上传截图识别" size="s">
      <div class="upload-body">
        <label class="drop-zone" :class="{ 'drop-zone--drag': dragging }" v-show="!recognizeResult"
          @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop">
          <input type="file" accept="image/*" style="display:none" @change="onFile" />
          <IconUpload2Outline class="drop-zone__icon" />
          <p class="drop-zone__text">{{ recognizing ? '识别中，请稍候…' : '点击上传或拖拽截图到这里' }}</p>
          <p class="drop-zone__hint">支持小红书 / 抖音 / B站 创作者中心数据截图</p>
        </label>

        <div class="recognize-result" v-if="recognizeResult">
          <img v-if="recognizeResult.screenshot" class="recognize-result__shot" :src="imgSrc(recognizeResult.screenshot)" alt="截图" />
          <p class="recognize-result__title">识别结果 · 请核对确认</p>
          <div class="dlg-form">
            <div class="dlg-item">
              <label>平台</label>
              <select v-model="recognizeResult.platform">
                <option v-for="p in extPlatforms" :key="p.value" :value="p.value">{{ p.label }}</option>
              </select>
            </div>
            <div class="dlg-item">
              <label>粉丝数</label>
              <input type="number" v-model="recognizeResult.followers" placeholder="0" />
            </div>
            <div class="dlg-item">
              <label>获赞与收藏</label>
              <input type="number" v-model="recognizeResult.likes_favorites" placeholder="0" />
            </div>
            <div class="dlg-item">
              <label>笔记数</label>
              <input type="number" v-model="recognizeResult.notes_count" placeholder="0" />
            </div>
          </div>
          <p class="dlg-warn">⚠ AI 识别可能有误差，请核对数字后再确认入库</p>
        </div>
      </div>
      <template #footer>
        <yk-space>
          <yk-button @click="closeUpload">取消</yk-button>
          <yk-button v-if="recognizeResult" @click="resetUpload">重新上传</yk-button>
          <yk-button type="primary" :disabled="!recognizeResult" @click="saveRecognized">确认入库</yk-button>
        </yk-space>
      </template>
    </yk-modal>

    <!-- ==================== 12b 手动填写弹窗 ==================== -->
    <yk-modal v-model="manualShow" title="手动填写">
      <div class="dlg-form">
        <div class="dlg-item">
          <label>选择平台</label>
          <select v-model="manualForm.platform">
            <option v-for="p in extPlatforms" :key="p.value" :value="p.value">{{ p.label }}</option>
          </select>
        </div>
        <div class="dlg-item">
          <label>粉丝数</label>
          <input type="number" v-model="manualForm.followers" placeholder="0" />
        </div>
        <div class="dlg-item">
          <label>获赞与收藏</label>
          <input type="number" v-model="manualForm.likes_favorites" placeholder="0" />
        </div>
        <div class="dlg-item">
          <label>笔记数</label>
          <input type="number" v-model="manualForm.notes_count" placeholder="0" />
        </div>
        <div class="dlg-item">
          <label>统计日期</label>
          <input type="date" v-model="manualForm.archive_date" />
        </div>
      </div>
      <template #footer>
        <yk-space>
          <yk-button @click="manualShow = false">取消</yk-button>
          <yk-button type="primary" @click="saveManual">保存</yk-button>
        </yk-space>
      </template>
    </yk-modal>

    <!-- ==================== 12d 编辑记录弹窗 ==================== -->
    <yk-modal v-model="editShow" title="编辑数据记录">
      <div class="dlg-form" v-if="editForm">
        <div class="dlg-item">
          <label>平台</label>
          <select v-model="editForm.platform">
            <option v-for="p in extPlatforms" :key="p.value" :value="p.value">{{ p.label }}</option>
          </select>
        </div>
        <div class="dlg-item">
          <label>统计日期</label>
          <input type="date" v-model="editForm.archive_date" />
        </div>
        <div class="dlg-item">
          <label>粉丝数</label>
          <input type="number" v-model="editForm.followers" placeholder="0" />
        </div>
        <div class="dlg-item">
          <label>获赞与收藏</label>
          <input type="number" v-model="editForm.likes_favorites" placeholder="0" />
        </div>
        <div class="dlg-item">
          <label>笔记数</label>
          <input type="number" v-model="editForm.notes_count" placeholder="0" />
        </div>
        <button class="dlg-delete" @click="removeRec(editForm.id, true)">删除此记录</button>
      </div>
      <template #footer>
        <yk-space>
          <yk-button @click="editShow = false">取消</yk-button>
          <yk-button type="primary" @click="saveEdit">保存修改</yk-button>
        </yk-space>
      </template>
    </yk-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import { YkMessage } from '@yike-design/ui'
import { archiveListApi, archivePageApi, archiveLocalApi, archiveSaveApi, archiveConfirmApi, archiveDeleteApi, archiveRecognizeApi } from '../../api/community'
import { fileUrl } from '../../utils/env'

// 外部平台（入库记录的平台集合；本平台 local 是实时统计，不入库）
const extPlatforms = [
  { label: '小红书', value: 'xiaohongshu' },
  { label: '抖音', value: 'douyin' },
  { label: 'B站', value: 'bilibili' },
]
const tabs = [
  { label: '总览', value: 'overview' },
  { label: '本平台', value: 'local' },
  ...extPlatforms,
]
const manageChips = [{ label: '全部', value: '' }, ...extPlatforms, { label: '本平台', value: 'local' }]

const view = ref<'overview' | 'manage'>('overview')
const tab = ref('overview')
const range = ref<number>(30)
const allList = ref<any[]>([]) // 全量记录（日期升序，趋势图与数字卡用）
const localStat = ref<any>({})
const chartRef = ref<HTMLElement | null>(null)
const barChartRef = ref<HTMLElement | null>(null)
const pieChartRef = ref<HTMLElement | null>(null)
let chart: echarts.ECharts | null = null
let barChart: echarts.ECharts | null = null
let pieChart: echarts.ECharts | null = null

const imgSrc = (url: string) => fileUrl(url)
const fmt = (n: any) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString())
const platformLabel = (v: string) => (v === 'local' ? '本平台' : (extPlatforms.find((p) => p.value === v)?.label || v))
const today = () => new Date().toISOString().slice(0, 10)
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10)

// 趋势图数据：已确认记录 + 平台/时间范围过滤；总览按日期合计全平台
const chartList = computed(() => {
  const start = range.value === 0 ? '' : daysAgo(range.value)
  const confirmed = allList.value.filter((a) => a.confirmed === 1 && (!start || a.archive_date >= start))
  if (tab.value === 'overview') {
    const byDate: Record<string, any> = {}
    for (const a of confirmed) {
      const d = byDate[a.archive_date] || { archive_date: a.archive_date, followers: 0, likes_favorites: 0, notes_count: 0 }
      d.followers += Number(a.followers || 0)
      d.likes_favorites += Number(a.likes_favorites || 0)
      d.notes_count += Number(a.notes_count || 0)
      byDate[a.archive_date] = d
    }
    return Object.values(byDate).sort((a, b) => (a.archive_date < b.archive_date ? -1 : 1))
  }
  return confirmed.filter((a) => a.platform === tab.value)
})

// 数字卡：总览=各外部平台最新一条合计；单平台=该平台最新一条
const currentStats = computed(() => {
  const pick = (platform: string) => {
    const rows = allList.value.filter((a) => a.platform === platform && a.confirmed === 1)
    return rows.length ? rows[rows.length - 1] : null
  }
  if (tab.value === 'overview') {
    const latest = extPlatforms.map((p) => pick(p.value)).filter(Boolean)
    return {
      followers: latest.reduce((s, a) => s + Number(a.followers || 0), 0),
      likes_favorites: latest.reduce((s, a) => s + Number(a.likes_favorites || 0), 0),
      notes_count: latest.reduce((s, a) => s + Number(a.notes_count || 0), 0),
      empty: latest.length === 0,
    }
  }
  const one = pick(tab.value)
  return one
    ? { followers: one.followers, likes_favorites: one.likes_favorites, notes_count: one.notes_count, empty: false }
    : { followers: null, likes_favorites: null, notes_count: null, empty: true }
})

// 各平台对比（柱状图+饼图数据）：取每个外部平台最新一条已确认记录
const platformCompare = computed(() => {
  const latest = extPlatforms.map((p) => {
    const rows = allList.value.filter((a) => a.platform === p.value && a.confirmed === 1)
    return { name: p.label, row: rows.length ? rows[rows.length - 1] : null }
  })
  return {
    hasData: latest.some((x) => x.row),
    names: latest.map((x) => x.name),
    followers: latest.map((x) => (x.row ? Number(x.row.followers || 0) : 0)),
    likes: latest.map((x) => (x.row ? Number(x.row.likes_favorites || 0) : 0)),
    notes: latest.map((x) => (x.row ? Number(x.row.notes_count || 0) : 0)),
  }
})

const getData = () => {
  archiveListApi({}).then((res: any) => {
    if (res && res.code === 200) {
      allList.value = res.data.list || []
      renderChart()
      renderCompare()
    }
  })
}

const getLocal = () => {
  archiveLocalApi({}).then((res: any) => {
    if (res && res.code === 200) localStat.value = res.data
  })
}

const switchTab = (v: string) => {
  tab.value = v
  if (v === 'local') getLocal()
  renderChart()
  renderCompare()
}

// ==================== 趋势图 ====================
// 2026-12-15 张总验收 bug：切到「本平台」再切回来图消失——
// 本平台是 v-if 分支，趋势图 DOM 被卸载重建，而 echarts 实例还绑着旧 DOM。
// 修：nextTick 等 DOM 落地后，校验实例挂载点，对不上就 dispose 重新 init。
const renderChart = () => {
  if (tab.value === 'local') return
  const data = chartList.value
  if (data.length < 2) return
  nextTick(() => {
    const el = chartRef.value
    if (!el) return
    if (chart && chart.getDom() !== el) {
      chart.dispose()
      chart = null
    }
    if (!chart) chart = echarts.init(el)
    chart.setOption({
      tooltip: { trigger: 'axis' },
      legend: { data: ['粉丝数', '获赞与收藏', '笔记数'], top: 0, textStyle: { fontSize: 12 } },
      grid: { left: 50, right: 24, top: 36, bottom: 28 },
      xAxis: { type: 'category', data: data.map((a) => a.archive_date) },
      yAxis: { type: 'value' },
      series: [
        { name: '粉丝数', type: 'line', smooth: true, data: data.map((a) => Number(a.followers || 0)) },
        { name: '获赞与收藏', type: 'line', smooth: true, data: data.map((a) => Number(a.likes_favorites || 0)) },
        { name: '笔记数', type: 'line', smooth: true, data: data.map((a) => Number(a.notes_count || 0)) },
      ],
      color: ['#2b5aed', '#eaa640', '#42b883'],
    })
    chart.resize()
  })
}

watch(chartList, renderChart)

// 柱状图+饼图（仅总览页签）：与趋势图同款的 nextTick + 挂载点校验（v-if 分支会重建 DOM）
const renderCompare = () => {
  if (tab.value !== 'overview') return
  const pc = platformCompare.value
  if (!pc.hasData) return
  nextTick(() => {
    const barEl = barChartRef.value
    if (barEl) {
      if (barChart && barChart.getDom() !== barEl) { barChart.dispose(); barChart = null }
      if (!barChart) barChart = echarts.init(barEl)
      barChart.setOption({
        tooltip: { trigger: 'axis' },
        legend: { data: ['粉丝数', '获赞与收藏', '笔记数'], top: 0, textStyle: { fontSize: 12 } },
        grid: { left: 60, right: 16, top: 36, bottom: 28 },
        xAxis: { type: 'category', data: pc.names },
        yAxis: { type: 'value' },
        series: [
          { name: '粉丝数', type: 'bar', data: pc.followers, barMaxWidth: 28, itemStyle: { borderRadius: [4, 4, 0, 0] } },
          { name: '获赞与收藏', type: 'bar', data: pc.likes, barMaxWidth: 28, itemStyle: { borderRadius: [4, 4, 0, 0] } },
          { name: '笔记数', type: 'bar', data: pc.notes, barMaxWidth: 28, itemStyle: { borderRadius: [4, 4, 0, 0] } },
        ],
        color: ['#2b5aed', '#eaa640', '#42b883'],
      })
      barChart.resize()
    }
    const pieEl = pieChartRef.value
    if (pieEl) {
      if (pieChart && pieChart.getDom() !== pieEl) { pieChart.dispose(); pieChart = null }
      if (!pieChart) pieChart = echarts.init(pieEl)
      pieChart.setOption({
        tooltip: { trigger: 'item', formatter: '{b}：{c}（{d}%）' },
        legend: { orient: 'vertical', right: 12, top: 'center', textStyle: { fontSize: 12 } },
        series: [{
          name: '粉丝数',
          type: 'pie',
          radius: ['45%', '70%'],
          center: ['36%', '54%'],
          itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
          label: { show: false },
          data: pc.names.map((n, i) => ({ name: n, value: pc.followers[i] })),
        }],
        color: ['#2b5aed', '#eaa640', '#42b883'],
      })
      pieChart.resize()
    }
  })
}

watch(platformCompare, renderCompare)

// ==================== 数据管理子页 ====================
const manageList = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 10
const managePlatform = ref('')
const manageRange = ref<number>(90)
const search = ref('')
let searchTimer: ReturnType<typeof setTimeout> | null = null

const openManage = () => {
  view.value = 'manage'
  getManageList(1)
}

const getManageList = (page?: number) => {
  if (page) nowPage.value = page
  if (managePlatform.value === 'local') {
    manageList.value = []
    total.value = 0
    return
  }
  archivePageApi({
    platform: managePlatform.value,
    search: search.value.trim(),
    startDate: manageRange.value === 0 ? '' : daysAgo(manageRange.value),
    pageSize,
    nowPage: nowPage.value,
  }).then((res: any) => {
    if (res && res.code === 200) {
      manageList.value = res.data.list || []
      total.value = res.data.total || 0
    }
  })
}

const switchManagePlatform = (v: string) => {
  managePlatform.value = v
  getManageList(1)
}

const onSearch = () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => getManageList(1), 300)
}

const changePage = (e: number) => getManageList(e)

const sourceText = (a: any) => (a.confirmed !== 1 ? '待确认' : (a.screenshot ? '截图识别' : '手动填写'))

// ==================== 12a 上传截图识别 ====================
const uploadShow = ref(false)
const recognizing = ref(false)
const dragging = ref(false)
const recognizeResult = ref<any>(null)

const doRecognize = (file: File) => {
  const fd = new FormData()
  fd.append('file', file)
  recognizing.value = true
  archiveRecognizeApi(fd).then((res: any) => {
    recognizing.value = false
    if (res && res.code === 200) {
      recognizeResult.value = {
        platform: extPlatforms.some((p) => p.value === res.data.platform) ? res.data.platform : 'xiaohongshu',
        followers: res.data.followers ?? null,
        likes_favorites: res.data.likes_favorites ?? null,
        notes_count: res.data.notes_count ?? null,
        screenshot: res.data.screenshot || '',
      }
      YkMessage({ message: '识别完成，请核对预填数字', type: 'success' })
    } else {
      YkMessage({ message: res.message || '识别失败', type: 'error' })
    }
  }).catch(() => { recognizing.value = false })
}

const onFile = (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files && input.files[0]
  if (file) doRecognize(file)
  input.value = ''
}

const onDrop = (e: DragEvent) => {
  dragging.value = false
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]
  if (file) doRecognize(file)
}

const resetUpload = () => { recognizeResult.value = null }
const closeUpload = () => {
  uploadShow.value = false
  recognizeResult.value = null
}

const saveRecognized = () => {
  const r = recognizeResult.value
  if (!r) return
  archiveSaveApi({
    platform: r.platform,
    archive_date: today(),
    followers: r.followers,
    likes_favorites: r.likes_favorites,
    notes_count: r.notes_count,
    screenshot: r.screenshot,
    confirmed: 1,
  }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已确认入库', type: 'success' })
      closeUpload()
      getData()
    } else {
      YkMessage({ message: res.message || '保存失败', type: 'error' })
    }
  })
}

// ==================== 12b 手动填写 ====================
const manualShow = ref(false)
const manualForm = ref<any>({})

const openManual = () => {
  manualForm.value = { platform: 'xiaohongshu', followers: null, likes_favorites: null, notes_count: null, archive_date: today() }
  manualShow.value = true
}

const saveManual = () => {
  if (!manualForm.value.archive_date) {
    YkMessage({ message: '请选择统计日期', type: 'warning' })
    return
  }
  archiveSaveApi({ ...manualForm.value, confirmed: 1 }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已保存', type: 'success' })
      manualShow.value = false
      getData()
      // 从数据管理子页进来的，表格也顺手刷新
      if (view.value === 'manage') getManageList()
    } else {
      YkMessage({ message: res.message || '保存失败', type: 'error' })
    }
  })
}

// ==================== 12d 编辑 / 删除 / 确认 ====================
const editShow = ref(false)
const editForm = ref<any>(null)

const openEdit = (a: any) => {
  editForm.value = {
    id: a.id,
    platform: extPlatforms.some((p) => p.value === a.platform) ? a.platform : 'xiaohongshu',
    archive_date: a.archive_date,
    followers: a.followers,
    likes_favorites: a.likes_favorites,
    notes_count: a.notes_count,
  }
  editShow.value = true
}

const saveEdit = () => {
  archiveSaveApi(editForm.value).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已保存修改', type: 'success' })
      editShow.value = false
      getData()
      getManageList()
    } else {
      YkMessage({ message: res.message || '保存失败', type: 'error' })
    }
  })
}

const removeRec = (id: number, fromEdit = false) => {
  archiveDeleteApi({ id }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已删除', type: 'success' })
      if (fromEdit) editShow.value = false
      getData()
      getManageList()
    }
  })
}

const confirmRec = (a: any) => {
  archiveConfirmApi({ id: a.id }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已确认入库', type: 'success' })
      getData()
      getManageList()
    }
  })
}

// 窗口尺寸变化时同步图表尺寸
const onWindowResize = () => {
  chart?.resize()
  barChart?.resize()
  pieChart?.resize()
}
onMounted(() => {
  getData()
  window.addEventListener('resize', onWindowResize)
})
onUnmounted(() => {
  window.removeEventListener('resize', onWindowResize)
  chart?.dispose()
  barChart?.dispose()
  pieChart?.dispose()
  chart = null
  barChart = null
  pieChart = null
})
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.archive-view {
  width: 100%;
}

.archive-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-bottom: 16px;

  &__ops {
    display: flex;
    gap: 12px;
  }
}

.archive-title {
  font-size: 20px;
  font-weight: 700;
}

.archive-desc {
  font-size: 14px;
  color: rgba(30, 32, 37, 0.48);
  margin-top: 6px;
}

.btn {
  height: 40px;
  padding: 0 20px;
  border: none;
  border-radius: @radius-s;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;

  &--primary {
    background: linear-gradient(90deg, @moyu-blue 0%, #4a7bff 100%);
    color: #fff;
  }

  &--ghost {
    background: fade(@moyu-blue, 8%);
    color: @moyu-blue;
  }

  /* 数据管理子页的新增钮：跟搜索框一样高，不占太大视觉 */
  &--add {
    height: 32px;
    padding: 0 16px;
    border-radius: 999px;
    font-size: 14px;
  }
}

/* 平台页签 + 时间范围 */
.archive-tabs {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.tabs {
  display: flex;
  gap: 24px;
}

.tab {
  font-size: 17px;
  color: rgba(30, 32, 37, 0.64);
  cursor: pointer;
  padding-bottom: 6px;
  border-bottom: 3px solid transparent;
  /* 2026-12-15 第八轮：鼠标悬浮特效——字变蓝、轻微上浮、淡蓝下划线渐入 */
  transition: color 0.18s ease, transform 0.18s ease, border-bottom-color 0.18s ease;

  &:hover {
    color: @moyu-blue;
    transform: translateY(-2px);
    border-bottom-color: fade(@moyu-blue, 35%);
  }

  &.active {
    color: @moyu-blue;
    font-weight: 700;
    border-bottom-color: @moyu-blue;
  }
}

.range-select {
  height: 32px;
  padding: 0 10px;
  border: none;
  border-radius: 999px;
  background: #f0f2f5;
  color: rgba(30, 32, 37, 0.72);
  font-size: 14px;
  outline: none;
  cursor: pointer;
}

.archive-card {
  background: @bg-color-l;
  border-radius: @radius-m;
  padding: 24px;
  margin-bottom: 16px;
}

.card-title {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: @space-m;
}

/* 三张数字卡 */
.stat-cards {
  display: flex;
  gap: 16px;
}

.stat-card {
  flex: 1;
  background: #f7f8fa;
  border-radius: @radius-s;
  padding: 20px 24px;

  &__num {
    font-size: 28px;
    font-weight: 700;
  }

  &__label {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 6px;
  }
}

.archive-tip {
  font-size: 14px;
  color: rgba(30, 32, 37, 0.48);
  margin-top: 14px;
}

.chart {
  width: 100%;
  height: 280px;

  &--half {
    height: 260px;
  }
}

/* 柱状图+饼图并排（总览页签） */
.chart-cols {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;

  &__item {
    min-width: 0;
  }
}

.empty {
  height: 280px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 数据管理入口 */
.manage-entry {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: @bg-color-l;
  border-radius: @radius-m;
  padding: 20px 24px;
  cursor: pointer;

  &__title {
    font-size: 17px;
    font-weight: 700;
  }

  &__desc {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
    margin-top: 4px;
  }

  &__arrow {
    font-size: 20px;
    color: @moyu-blue;
    font-weight: 700;
  }
}

/* ========== 数据管理子页 ========== */
.manage-head {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;

  &__count {
    font-size: 15px;
    color: rgba(30, 32, 37, 0.48);
  }
}

.back-btn {
  height: 36px;
  padding: 0 18px;
  border: none;
  border-radius: 999px;
  background: @bg-color-l;
  color: rgba(30, 32, 37, 0.64);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.manage-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;

  &__right {
    display: flex;
    gap: 12px;
    align-items: center;
  }
}

.chips {
  display: flex;
  gap: 12px;
}

.chip {
  height: 30px;
  padding: 0 18px;
  border: none;
  border-radius: 999px;
  background: #f0f2f5;
  color: rgba(30, 32, 37, 0.72);
  font-size: 15px;
  cursor: pointer;

  &.active {
    background: @moyu-blue;
    color: #fff;
    font-weight: 700;
  }
}

.search-input {
  height: 32px;
  width: 180px;
  padding: 0 14px;
  border: none;
  border-radius: 999px;
  background: #f0f2f5;
  font-size: 14px;
  outline: none;
  color: @font-color-l;
}

/* 记录表格 */
.rec-thead,
.rec-row {
  display: flex;
  align-items: center;
}

.rec-thead {
  height: 44px;
  font-size: 14px;
  color: rgba(30, 32, 37, 0.48);
}

.rec-row {
  padding: 14px 0;
  border-top: 1px solid rgba(30, 32, 37, 0.08);
  font-size: 15px;
}

.c-date { width: 120px; flex-shrink: 0; }
.c-platform { width: 90px; flex-shrink: 0; }
.c-num { flex: 1; }
.c-source { width: 100px; flex-shrink: 0; }
.c-ops { width: 130px; flex-shrink: 0; display: flex; gap: 12px; }

.source-pill {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 13px;
  background: fade(@moyu-blue, 8%);
  color: @moyu-blue;

  &--draft {
    background: rgba(245, 159, 10, 0.12);
    color: #f59f0a;
  }
}

.op {
  padding: 0;
  border: none;
  background: none;
  font-size: 14px;
  color: rgba(30, 32, 37, 0.64);
  cursor: pointer;

  &--edit {
    color: @moyu-blue;
    font-weight: 700;
  }

  &--danger {
    color: #fa5247;
  }
}

.pagination {
  display: flex;
  justify-content: flex-end;
  padding: @space-m 0 0;
}

/* ========== 弹窗 ========== */
.upload-body {
  min-height: 180px;
}

.drop-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: @space-s;
  padding: 28px @space-xl;
  border: 1px dashed @gray-4;
  border-radius: @radius-m;
  background: @bg-color-m;
  cursor: pointer;
  transition: border-color @animatb, background @animatb;

  &--drag {
    border-color: @moyu-blue;
    background: fade(@moyu-blue, 8%);
  }

  &__icon {
    width: 28px;
    height: 28px;
    color: @font-color-s;
  }

  &__text {
    font-size: 18px;
    color: @font-color-l;
    margin: 0;
  }

  &__hint {
    font-size: 16px;
    color: @font-color-s;
    margin: 0;
  }
}

.recognize-result {
  &__shot {
    height: 72px;
    border-radius: @radius-s;
    margin-bottom: 12px;
  }

  &__title {
    font-size: 16px;
    font-weight: 700;
    margin-bottom: 12px;
  }
}

.dlg-form {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.dlg-item {
  display: flex;
  flex-direction: column;
  gap: 6px;

  label {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
  }

  input,
  select {
    height: 36px;
    padding: 0 10px;
    border: 1px solid rgba(30, 32, 37, 0.12);
    border-radius: @radius-s;
    font-size: 16px;
    outline: none;
    background: @bg-color-l;
    color: @font-color-l;

    &:focus {
      border-color: @moyu-blue;
    }
  }
}

.dlg-warn {
  font-size: 14px;
  color: #f59f0a;
  margin-top: 14px;
}

.dlg-delete {
  grid-column: 1 / -1;
  justify-self: start;
  padding: 0;
  border: none;
  background: none;
  font-size: 14px;
  color: #fa5247;
  cursor: pointer;
}
</style>
