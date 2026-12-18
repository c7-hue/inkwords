<template>
  <div class="datas">
    <div class="data-card card">
      <div class="data-card__title">
        <p class="data-card__title-name">访问量</p>
        <yk-text type="secondary">{{ summary.visit_total ?? 0 }} 次访问 · 今日 {{ summary.visit_today ?? 0 }} · 独立用户 {{ summary.visit_users ?? 0 }}</yk-text>
        <div class="radio-group">
          <label class="radio-button" :class="{ active: visitRadio === 'week' }">
            <input type="radio" v-model="visitRadio" value="week" name="visitGroup">
            <span>近一周</span>
          </label>
          <label class="radio-button" :class="{ active: visitRadio === 'month' }">
            <input type="radio" v-model="visitRadio" value="month" name="visitGroup">
            <span>近一月</span>
          </label>
        </div>
      </div>
      <LineChart v-if="visitList.length" chart-height="208px" :data="visitList"/>
      <div v-else class="data-card__empty">还没有访问记录，浏览平台页面后这里会出现真实曲线</div>
    </div>
    <div class="data-card">
       <div class="data-card__title">
        <p class="data-card__title-name">页面访问分布</p>
        <yk-text type="secondary">各页面访问次数占比（Top 10）</yk-text>
      </div>
      <div style="display: flex;">
        <PieChart v-if="topPositions.length" title="页面访问" :data="topPositions" chart-height="208px"/>
        <div v-else class="data-card__empty">暂无访问分布数据</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref ,onMounted,watch} from 'vue'

import {LineChart,PieChart} from '../echarts/index'
import { visitStatsApi } from '../../api/community'

// 访问量（真实埋点数据）
const visitList = ref<any[]>([])
const summary = ref<any>({})
const topPositions = ref<any[]>([])

const getVisit = (days: number) => {
  visitStatsApi({ days }).then((res: any) => {
    if (res && res.code === 200) {
      visitList.value = res.data.list || []
      summary.value = res.data.summary || {}
      // 后端返回 {position, count}，饼图要 {name, value}
      topPositions.value = (res.data.top || []).map((t: any) => ({ name: t.position, value: t.count }))
    }
  }).catch(() => {})
}

const visitRadio = ref('week')

// 监听 visitRadio 的变化
watch(visitRadio, (newValue) => {
  getVisit(newValue === 'week' ? 7 : 30);
});

onMounted(()=>{
  getVisit(visitRadio.value === 'week' ? 7 : 30)
})
</script>

<style lang="less" scoped>
.datas {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: @space-xl;
}

.radio-group {
  display: inline-flex;
  border-radius: 4px;
  overflow: hidden;
  border: 1px solid #d9d9d9;
}

.radio-button {
  position: relative;
  cursor: pointer;
  padding: 8px 16px;
  font-size: 16px;
  background-color: #fff;
  border-right: 1px solid #d9d9d9;
  transition: all 0.3s;
  margin: 0;

  &:last-child {
    border-right: none;
  }

  &.active {
    background-color: #1890ff;
    color: #fff;
  }

  input[type="radio"] {
    position: absolute;
    opacity: 0;
    width: 0;
    height: 0;
  }
}

.data-card__empty {
  height: 208px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  color: @font-color-ss;
}
</style>
