<template>
  <div class="platform-stats">
    <div class="platform-stats__head">
      <p class="platform-stats__name">平台数据</p>
      <yk-text type="primary" style="cursor: pointer;" v-show="stats.audit_pending > 0" @click="goAudit">
        {{ stats.audit_pending }} 条待审核 →
      </yk-text>
    </div>
    <div class="platform-stats__grid">
      <div class="stat" v-for="s in items" :key="s.label">
        <p class="stat__num">{{ s.value }}</p>
        <p class="stat__label">{{ s.label }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { adminStatsApi } from '../../api/community'

const router = useRouter()
const stats = ref<any>({})

const items = computed(() => [
  { label: '注册用户', value: stats.value.user_count ?? 0 },
  { label: '社区笔记', value: stats.value.note_count ?? 0 },
  { label: '待审核', value: stats.value.audit_pending ?? 0 },
  { label: '点赞总数', value: stats.value.praise_count ?? 0 },
  { label: '收藏总数', value: stats.value.fav_count ?? 0 },
  { label: '评论总数', value: stats.value.comment_count ?? 0 },
  { label: '关注总数', value: stats.value.follow_count ?? 0 },
])

const goAudit = () => router.push('/admin/audit')

onMounted(() => {
  adminStatsApi({}).then((res: any) => {
    if (res && res.code === 200) stats.value = res.data || {}
  })
})
</script>

<style lang="less" scoped>
.platform-stats {
  width: 100%;
  background: @bg-color-l;
  border-radius: @radius-m;
  padding: @space-l;
  margin-bottom: @space-xl;

  &__head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: @space-m;
  }

  &__name {
    font-size: 18px;
    font-weight: 600;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: @space-m;
  }
}

.stat {
  text-align: center;
  padding: @space-m 0;
  background: @bg-color-m;
  border-radius: @radius-s;

  &__num {
    font-size: 24px;
    font-weight: 700;
    color: @font-color-l;
  }

  &__label {
    font-size: 14px;
    color: @font-color-s;
    margin-top: 4px;
  }
}
</style>
