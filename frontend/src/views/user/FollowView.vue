<template>
  <div class="follow-view">
    <div class="follow-view__bar">
      <yk-space dir="horizontal" :size="16" align="center">
        <span class="tab" :class="{ active: type === 'following' }" @click="switchTab('following')">我关注的（{{ followingCount }}）</span>
        <span class="tab" :class="{ active: type === 'follower' }" @click="switchTab('follower')">关注我的（{{ followerCount }}）</span>
      </yk-space>
    </div>

    <div class="follow-view__list">
      <div class="user-row" v-for="u in list" :key="u.id">
        <yk-space dir="horizontal" :size="12" align="center" style="flex:1;min-width:0;">
          <yk-avatar :size="40" :img-url="u.avatar ? imgSrc(u.avatar) : undefined" @click="goProfile(u.id)">
            {{ (u.nickname || u.name || '友')[0] }}
          </yk-avatar>
          <yk-space dir="vertical" :size="0">
            <span class="user-name" @click="goProfile(u.id)">{{ u.nickname || u.name }}</span>
            <span class="user-bio">{{ u.bio || '这个人很懒，什么都没留下' }}</span>
          </yk-space>
        </yk-space>
        <yk-button
          v-if="!u.is_self"
          size="s"
          :type="u.following ? 'secondary' : 'primary'"
          @click="toggle(u)"
        >{{ u.following ? '已关注' : '关注' }}</yk-button>
      </div>

      <div class="empty" v-show="list.length === 0">
        <yk-empty :description="type === 'following' ? '还没有关注的人' : '还没有粉丝'" type="secondary"></yk-empty>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { followListApi, followStatsApi, followApi } from '../../api/community'
import { fileUrl } from '../../utils/env'

const router = useRouter()

const type = ref<string>('following')
const list = ref<any[]>([])
const followingCount = ref(0)
const followerCount = ref(0)

const imgSrc = (url: string) => fileUrl(url)

const getStats = () => {
  followStatsApi({}).then((res: any) => {
    if (res && res.code === 200) {
      followingCount.value = res.data.following_count || 0
      followerCount.value = res.data.follower_count || 0
    }
  })
}

const getData = () => {
  followListApi({ type: type.value, pageSize: 50, nowPage: 1 }).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
    }
  })
}

const switchTab = (t: string) => {
  type.value = t
  getData()
}

const toggle = (u: any) => {
  followApi({ followingId: u.id }).then((res: any) => {
    if (res && res.code === 200) {
      u.following = res.data.following
      YkMessage({ message: res.data.following ? '关注成功' : '已取消关注', type: 'success' })
      getStats()
      // 「我关注的」里取关后这个人就不该再留在列表里，否则页签数字变了、人还在
      if (type.value === 'following') getData()
    } else {
      YkMessage({ message: res.message || '操作失败', type: 'error' })
    }
  })
}

const goProfile = (uid: number) => router.push({ path: '/profile', query: { uid } })

onMounted(() => {
  getStats()
  getData()
})
</script>

<style lang="less" scoped>
.follow-view {
  width: 100%;

  &__bar {
    padding: @space-m @space-l;
    background: @bg-color-l;
    border-radius: @radius-m;
    margin-bottom: @space-l;
  }

  // 列表容器用普通 flex 列：yk-space 默认 align=start，子项会按内容收缩导致行宽不齐、空状态偏左
  &__list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
}

.tab {
  font-size: 17px;
  color: @font-color-s;
  cursor: pointer;
  padding: 4px 12px;
  border-radius: @radius-s;

  &:hover {
    color: @font-color-l;
  }

  &.active {
    color: @font-color-l;
    font-weight: 700;
    background: @bg-color-m;
  }
}

.user-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: @space-l;
  background: @bg-color-l;
  border-radius: @radius-m;
}

.user-name {
  font-size: 17px;
  font-weight: 600;
  cursor: pointer;
}

.user-bio {
  font-size: 14px;
  color: @font-color-s;
}

.empty {
  height: 300px;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
