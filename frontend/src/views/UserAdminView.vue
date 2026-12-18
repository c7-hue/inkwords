<template>
  <div class="user-admin">
    <!-- 18 画板头部：标题 18Bold + 「共 N 人」12 灰 -->
    <div class="user-admin__head">
      <p class="user-admin__title">用户管理</p>
      <p class="user-admin__total">共 {{ total }} 人</p>
    </div>

    <!-- 搜索行：灰底 r999 框 320x40 + 渐变「搜索」钮 88x40 -->
    <div class="user-admin__searchbar">
      <input
        class="search-input"
        v-model="searchInput"
        placeholder="🔍  搜索昵称 / 账号"
        @keyup.enter="doSearch"
      />
      <button class="search-btn" @click="doSearch">搜索</button>
    </div>

    <!-- 用户表 -->
    <div class="user-admin__card">
      <div class="urow urow--head">
        <span class="urow__col urow__col--user">用户</span>
        <span class="urow__col urow__col--name">账号</span>
        <span class="urow__col urow__col--date">注册时间</span>
        <span class="urow__col urow__col--notes">笔记数</span>
        <span class="urow__col urow__col--status">状态</span>
        <span class="urow__col urow__col--ops">操作</span>
      </div>
      <template v-if="list.length">
        <div class="urow" v-for="u in list" :key="u.id">
          <span class="urow__col urow__col--user">
            <yk-avatar v-if="u.avatar" :img-url="imgSrc(u.avatar)" :size="40"></yk-avatar>
            <yk-avatar v-else :size="40">{{ (u.nickname || u.name || '友')[0] }}</yk-avatar>
            <span class="urow__nick">{{ u.nickname || u.name }}</span>
          </span>
          <span class="urow__col urow__col--name dim">{{ u.name }}</span>
          <span class="urow__col urow__col--date dim">{{ (u.moment || '').slice(0, 10) }}</span>
          <span class="urow__col urow__col--notes">{{ u.note_count ?? 0 }}</span>
          <span class="urow__col urow__col--status">
            <span class="status-pill" :class="u.status === 1 ? 'status-pill--green' : 'status-pill--red'">
              {{ u.status === 1 ? '正常' : '禁用' }}
            </span>
          </span>
          <span class="urow__col urow__col--ops">
            <!-- 弹层触发器只能有一个根节点；yike 弹层只在挂载时取一次触发器内容，状态变了靠 key 重建 -->
            <yk-popconfirm
              v-if="u.role !== 1"
              :key="u.status"
              :content="u.status === 1 ? '禁用后该用户将无法登录，确认？' : '解除禁用，确认？'"
              @confirm="setStatus(u)"
            >
              <span class="op-link" :class="u.status === 1 ? 'op-link--red' : 'op-link--green'">
                {{ u.status === 1 ? '禁用' : '启用' }}
              </span>
            </yk-popconfirm>
            <span v-else class="dim">—</span>
          </span>
        </div>
      </template>
      <div class="user-admin__empty" v-else>
        <yk-empty description="没有找到用户" type="secondary"></yk-empty>
      </div>
    </div>

    <div class="user-admin__pagination" v-show="total / pageSize > 1">
      <yk-pagination :total="total" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { YkMessage } from '@yike-design/ui'
import { adminUserListApi, adminUserStatusApi } from '../api/community'
import { fileUrl } from '../utils/env'

// 后台·用户管理（18 画板）：搜索 + 六列表格 + 状态胶囊 + 禁用/启用
const list = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 10
const searchTerm = ref('')
const searchInput = ref('')

const imgSrc = (url: string) => fileUrl(url)

const getData = () => {
  adminUserListApi({ pageSize, nowPage: nowPage.value, searchTerm: searchTerm.value || undefined }).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
      total.value = res.data.total || 0
    }
  })
}

const doSearch = () => {
  searchTerm.value = searchInput.value.trim()
  nowPage.value = 1
  getData()
}

// 清空搜索框时自动恢复全量列表
watch(searchInput, (v) => {
  if (!v.trim() && searchTerm.value) doSearch()
})

const setStatus = (u: any) => {
  const next = u.status === 1 ? 0 : 1
  adminUserStatusApi({ id: u.id, status: next }).then((res: any) => {
    if (res && res.code === 200) {
      u.status = next
      YkMessage({ message: next === 1 ? '已解除禁用' : '已禁用', type: 'success' })
    } else {
      YkMessage({ message: res.message || '操作失败', type: 'error' })
    }
  })
}

const changePage = (e: number) => {
  nowPage.value = e
  getData()
}

onMounted(getData)
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.user-admin {
  width: 100%;
  max-width: 1176px;

  &__head {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 16px;
  }

  &__title {
    font-size: 20px;
    font-weight: 700;
  }

  &__total {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
  }

  &__searchbar {
    display: flex;
    gap: 16px;
    margin-bottom: 20px;
  }

  &__card {
    background: @bg-color-l;
    border-radius: @radius-m;
    padding: 4px 20px;
  }

  &__empty {
    padding: 40px 0;
  }

  &__pagination {
    margin-top: 16px;
    display: flex;
    justify-content: flex-end;
  }
}

// 画板：320x40 灰底 r999 搜索框 + 88x40 渐变搜索钮
.search-input {
  width: 320px;
  height: 40px;
  padding: 0 20px;
  border: none;
  border-radius: 999px;
  background: #f0f2f5;
  font-size: 15px;
  outline: none;
  box-sizing: border-box;
  color: @font-color-l;

  &::placeholder {
    color: rgba(30, 32, 37, 0.48);
  }
  &:focus {
    box-shadow: 0 0 0 1.5px fade(@moyu-blue, 55%);
  }
}

.search-btn {
  width: 88px;
  height: 40px;
  border: none;
  border-radius: @radius-s;
  background: linear-gradient(90deg, @moyu-blue 0%, #4a7bff 100%);
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

// 六列行：用户(含头像) / 账号 / 注册时间 / 笔记数 / 状态 / 操作
.urow {
  display: grid;
  grid-template-columns: minmax(180px, 1.4fr) 1fr 1fr 0.7fr 0.6fr 0.5fr;
  align-items: center;
  gap: 12px;
  padding: 14px 0;
  border-top: 1px solid rgba(30, 32, 37, 0.08);

  &--head {
    border-top: none;
    padding: 18px 0 10px;
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
  }

  &__col--user {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  &__nick {
    font-size: 16px;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__col--notes {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.72);
  }

  .dim {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.64);
  }
}

// 状态胶囊 64x26 r999：正常绿 / 禁用红
.status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 26px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;

  &--green {
    background: rgba(31, 180, 162, 0.12);
    color: #1fb4a2;
  }

  &--red {
    background: rgba(250, 82, 71, 0.1);
    color: #fa5247;
  }
}

// 操作文字钮：正常用户红「禁用」，被禁用户绿「启用」
.op-link {
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;

  &--red {
    color: #fa5247;
  }

  &--green {
    color: #1fb4a2;
  }

  &:hover {
    opacity: 0.75;
  }
}
</style>
