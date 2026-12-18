<template>
  <div class="user-settings">
    <!-- 资料卡 -->
    <div class="user-settings__card profile">
      <yk-avatar v-if="avatarUrl" :img-url="avatarUrl" :size="96"></yk-avatar>
      <yk-avatar v-else :size="96">{{ displayName.slice(0, 1) }}</yk-avatar>
      <div class="profile__main">
        <p class="profile__nickname">
          {{ displayName }}
          <yk-tag v-if="info.role === 1" size="s">管理员</yk-tag>
        </p>
        <yk-text type="third">账号 {{ info.name || userStore.name }}</yk-text>
        <p class="profile__bio" v-if="info.bio">{{ info.bio }}</p>
        <yk-text v-else type="third">还没有写简介</yk-text>
        <div class="profile__meta">
          <span>邮箱：{{ info.email || '未设置' }}</span>
          <span>注册于 {{ info.moment ? momentd(new Date(info.moment)) : '-' }}</span>
        </div>
      </div>
      <yk-button type="secondary" @click="showModify">修改资料</yk-button>
    </div>

    <!-- 社区数据 -->
    <div class="user-settings__card">
      <p class="user-settings__title">社区数据</p>
      <div class="stats">
        <div class="stat" v-for="s in socialStats" :key="s.label">
          <p class="stat__num">{{ s.value }}</p>
          <p class="stat__label">{{ s.label }}</p>
        </div>
      </div>
    </div>

    <!-- 创作中心 -->
    <div class="user-settings__card">
      <p class="user-settings__title">创作中心</p>
      <div class="stats">
        <div class="stat" v-for="s in studioStats" :key="s.label">
          <p class="stat__num">{{ s.value }}</p>
          <p class="stat__label">{{ s.label }}</p>
        </div>
      </div>
    </div>
    <!-- 修改个人资料弹窗 -->
    <ModifyPersonalInformation ref="modifyRef" @updated="onUpdated"/>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fileUrl } from '@/utils/env'
import { getUserInfoApi, overviewApi } from '@/api/index'
import { userProfileApi } from '@/api/community'
import { useUserStore } from '@/store/user'
import { momentd } from '@/utils/moment'
import ModifyPersonalInformation from './Modify_personal_information.vue'

const userStore = useUserStore()

// 资料（昵称为空时回退显示登录账号名）
const info = ref<{ name?: string; nickname?: string; avatar?: string; email?: string; bio?: string; role?: number; moment?: string }>({})
const avatarUrl = ref('')
const displayName = computed(() => info.value.nickname || info.value.name || userStore.name || '未设置昵称')
const modifyRef = ref<InstanceType<typeof ModifyPersonalInformation>>()

// 社区数据 / 创作中心数据
const social = ref({ following_count: 0, follower_count: 0, note_count: 0, praise_total: 0 })
const studio = ref({ article: 0, gallery: 0, diary: 0, file: '0B' })
const socialStats = computed(() => [
  { label: '关注', value: social.value.following_count },
  { label: '粉丝', value: social.value.follower_count },
  { label: '公开笔记', value: social.value.note_count },
  { label: '获赞', value: social.value.praise_total },
])
const studioStats = computed(() => [
  { label: '图文笔记', value: studio.value.article },
  { label: '图库作品', value: studio.value.gallery },
  { label: '随笔', value: studio.value.diary },
  { label: '文件占用', value: studio.value.file },
])

const applyInfo = (data: { nickname?: string; avatar?: string; email?: string; bio?: string; name?: string; role?: number; moment?: string }) => {
  info.value = { ...info.value, ...data }
  avatarUrl.value = fileUrl(data.avatar)
}

// 打开修改资料弹窗
const showModify = () => {
  modifyRef.value?.open()
}

// 弹窗保存成功后刷新展示
const onUpdated = (data: { nickname: string; avatar: string; email: string; bio?: string }) => {
  applyInfo(data)
}

// 初始化拉取资料与各项统计
const loadInfo = () => {
  getUserInfoApi({ token: userStore.token }).then((res: any) => {
    if (res && res.code === 200) applyInfo(res.data)
  })
  userProfileApi({ uid: userStore.id }).then((res: any) => {
    if (res && res.code === 200) social.value = res.data
  })
  overviewApi({ token: userStore.token }).then((res: any) => {
    if (res && res.code === 200) studio.value = res.data
  })
}

onMounted(loadInfo)
</script>

<style lang="less" scoped>
.user-settings{
  display: flex;
  flex-direction: column;
  gap: @space-l;
  width: 100%;

  &__card{
    background-color: @bg-color-l;
    border-radius: @radius-m;
    padding: @space-xl;
    width: 100%;
    box-sizing: border-box;
  }

  &__title{
    font-size: 17px;
    font-weight: 600;
    color: @font-color-l;
    margin-bottom: @space-l;
  }
}

.profile{
  display: flex;
  align-items: center;
  gap: @space-l;

  &__main{
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__nickname{
    font-size: 22px;
    font-weight: 600;
    color: @font-color-l;
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__bio{
    font-size: 16px;
    color: @font-color-s;
    margin: 0;
    white-space: pre-wrap;
  }

  &__meta{
    display: flex;
    gap: @space-l;
    font-size: 15px;
    color: @font-color-ss;
    margin-top: 4px;
  }
}

.stats{
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: @space-m;
}

.stat{
  text-align: center;
  padding: @space-m 0;
  background: @bg-color-m;
  border-radius: @radius-s;

  &__num{
    font-size: 26px;
    font-weight: 700;
    color: @font-color-l;
    margin: 0;
  }

  &__label{
    font-size: 14px;
    color: @font-color-s;
    margin: 4px 0 0;
  }
}
</style>
