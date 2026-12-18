<template>
  <div class="comment-admin">
    <!-- 19 画板头部：标题 18Bold + 「共 N 条」12 灰，右侧搜索框 -->
    <div class="comment-admin__head">
      <div class="comment-admin__title-wrap">
        <p class="comment-admin__title">评论管理</p>
        <p class="comment-admin__total">共 {{ total.toLocaleString() }} 条</p>
      </div>
      <div class="comment-admin__search">
        <input
          v-model="searchInput"
          placeholder="🔍 搜索评论内容"
          @keyup.enter="doSearch"
        />
      </div>
    </div>

    <!-- 评论列表卡 -->
    <div class="comment-admin__card">
      <template v-if="list.length">
        <div class="crow" v-for="(c, i) in list" :key="c.id" :class="{ 'crow--line': i > 0 }">
          <span class="crow__quote"></span>
          <div class="crow__main">
            <p class="crow__content">{{ c.content }}</p>
            <p class="crow__meta">《{{ c.article_title || '已删除笔记' }}》· {{ c.user_nickname || c.user_name }} · {{ momentRel(c.moment) }}</p>
          </div>
          <yk-popconfirm title="删除这条评论？其楼中楼回复会一并删除" placement="bottomRight" @confirm="remove(c)">
            <span class="crow__del">删除</span>
          </yk-popconfirm>
        </div>
      </template>
      <div class="comment-admin__empty" v-else>
        <yk-empty :description="search ? '没有匹配的评论' : '全站还没有评论'" type="secondary"></yk-empty>
      </div>
    </div>

    <div class="comment-admin__pagination" v-show="total / pageSize > 1">
      <yk-pagination :total="total" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { YkMessage } from '@yike-design/ui'
import { adminCommentListApi, adminCommentDeleteApi } from '../api/community'
import { momentRel } from '../utils/moment'

// 后台·评论管理（19 画板）：全站评论搜索/删除
const list = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 8
const search = ref('')
const searchInput = ref('')

const getData = () => {
  adminCommentListApi({ search: search.value, pageSize, nowPage: nowPage.value }).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
      total.value = res.data.total || 0
    }
  })
}

const doSearch = () => {
  search.value = searchInput.value.trim()
  nowPage.value = 1
  getData()
}

// 清空搜索框时自动恢复全量列表
watch(searchInput, (v) => {
  if (!v.trim() && search.value) doSearch()
})

const remove = (c: any) => {
  adminCommentDeleteApi({ id: c.id }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已删除', type: 'success' })
      getData()
    } else {
      YkMessage({ message: res?.message || '删除失败', type: 'error' })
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

.comment-admin {
  width: 100%;
  max-width: 1176px;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 16px;
  }

  &__title-wrap {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }

  &__title {
    font-size: 20px;
    font-weight: 700;
  }

  &__total {
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
  }

  // 设计稿：280x36 白底 r10 描边搜索框
  &__search {
    width: 280px;
    height: 36px;

    input {
      width: 100%;
      height: 100%;
      padding: 0 14px;
      border: 1px solid #e5e7ec;
      border-radius: 10px;
      background: @bg-color-l;
      font-size: 15px;
      outline: none;
      box-sizing: border-box;
      color: @font-color-l;

      &::placeholder {
        color: rgba(30, 32, 37, 0.48);
      }
      &:focus {
        border-color: fade(@moyu-blue, 55%);
      }
    }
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

// 每行：引用条 + 内容/meta + 删除，行间 1px 分隔线
.crow {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 22px 0;

  &--line {
    border-top: 1px solid rgba(30, 32, 37, 0.08);
  }

  &__quote {
    width: 3px;
    height: 40px;
    border-radius: 2px;
    background: fade(@moyu-blue, 32%);
    flex-shrink: 0;
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__content {
    font-size: 16px;
    font-weight: 700;
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__meta {
    margin-top: 8px;
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
  }

  &__del {
    font-size: 14px;
    font-weight: 700;
    color: #fa5247;
    cursor: pointer;
    flex-shrink: 0;

    &:hover {
      opacity: 0.75;
    }
  }
}
</style>
