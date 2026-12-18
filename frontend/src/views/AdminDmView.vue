<template>
  <div class="dm-admin">
    <!-- 20 画板头部：标题 18Bold + 「共 N 条」12 灰 -->
    <div class="dm-admin__head">
      <p class="dm-admin__title">私信管理</p>
      <p class="dm-admin__total">共 {{ total.toLocaleString() }} 条</p>
    </div>

    <!-- 私信列表卡 -->
    <div class="dm-admin__card">
      <template v-if="list.length">
        <div class="drow" v-for="(m, i) in list" :key="m.id" :class="{ 'drow--line': i > 0 }">
          <span class="drow__quote"></span>
          <div class="drow__main">
            <p class="drow__content">{{ m.content }}</p>
            <p class="drow__meta">{{ m.sender_nickname || m.user_name }} → {{ m.receiver_nickname || ('用户' + m.to_id) }} · {{ momentRel(m.moment) }}</p>
          </div>
          <yk-popconfirm title="删除这条私信？" placement="bottomRight" @confirm="remove(m)">
            <span class="drow__del">删除</span>
          </yk-popconfirm>
        </div>
      </template>
      <div class="dm-admin__empty" v-else>
        <yk-empty description="全站还没有私信" type="secondary"></yk-empty>
      </div>
    </div>

    <!-- 设计稿底部提示 -->
    <p class="dm-admin__tip">管理员可查看全站私信、删除违规内容</p>

    <div class="dm-admin__pagination" v-show="total / pageSize > 1">
      <yk-pagination :total="total" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { YkMessage } from '@yike-design/ui'
import { adminDmListApi, adminDmDeleteApi } from '../api/community'
import { momentRel } from '../utils/moment'

// 后台·私信管理（20 画板）：全站私信查看/删除
// meta 在画板「发送人 · 时间」基础上补了接收人（管理员需要知道流向，否则无从判断违规）
const list = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 8

const getData = () => {
  adminDmListApi({ pageSize, nowPage: nowPage.value }).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
      total.value = res.data.total || 0
    }
  })
}

const remove = (m: any) => {
  adminDmDeleteApi({ id: m.id }).then((res: any) => {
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

.dm-admin {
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

  &__card {
    background: @bg-color-l;
    border-radius: @radius-m;
    padding: 4px 20px;
  }

  &__empty {
    padding: 40px 0;
  }

  // 设计稿：11px 灰，列表卡下方
  &__tip {
    margin-top: 14px;
    font-size: 13px;
    color: rgba(30, 32, 37, 0.48);
  }

  &__pagination {
    margin-top: 16px;
    display: flex;
    justify-content: flex-end;
  }
}

// 每行：引用条 + 内容/meta + 删除，行间 1px 分隔线（与评论管理同款）
.drow {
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
