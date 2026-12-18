<template>
  <div class="audit-view">
    <!-- 17 画板头部：标题 18Bold + 「待审核 N 篇」12 灰 -->
    <div class="audit-view__head">
      <p class="audit-view__title">内容审核</p>
      <p class="audit-view__total">{{ tabLabel }} {{ total }} 篇</p>
    </div>

    <!-- chips：待审核 / 已通过 / 已驳回 -->
    <div class="audit-chips">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="chip"
        :class="{ 'chip--active': tab === t.key }"
        @click="switchTab(t.key)"
      >{{ t.label }}</button>
    </div>

    <!-- 审核列表卡 -->
    <div class="audit-view__card">
      <template v-if="list.length">
        <div class="arow" v-for="(a, i) in list" :key="a.id" :class="{ 'arow--line': i > 0 }">
          <div class="arow__thumb">
            <img v-if="a.cover" :src="imgSrc(a.cover)" alt="" />
          </div>
          <div class="arow__main">
            <p class="arow__title">{{ a.title }}</p>
            <p class="arow__meta">{{ a.nickname || a.name }} · 提交于 {{ momentRel(a.moment) }}</p>
            <p class="arow__intro">{{ a.introduce || '（没有简介）' }}</p>
            <p class="arow__reason" v-if="tab === 2 && a.audit_reason">驳回原因：{{ a.audit_reason }}</p>
          </div>
          <div class="arow__ops">
            <button class="btn-preview" @click="preview(a.id)">预览</button>
            <template v-if="tab === 0">
              <button class="btn-pass" @click="pass(a)">通过</button>
              <button class="btn-reject" @click="openReject(a)">驳回</button>
            </template>
            <span v-else class="status-pill" :class="tab === 1 ? 'status-pill--green' : 'status-pill--red'">
              {{ tab === 1 ? '已通过' : '已驳回' }}
            </span>
          </div>
        </div>
      </template>
      <div class="audit-view__empty" v-else>
        <yk-empty :description="`没有${tabLabel}的笔记`" type="secondary"></yk-empty>
      </div>
    </div>

    <!-- 画板底部提示 -->
    <p class="audit-view__tip">驳回需填写原因，将通过消息通知作者</p>

    <div class="audit-view__pagination" v-show="total / pageSize > 1">
      <yk-pagination :total="total" size="m" :default-page-size="pageSize" :current="nowPage" @change="changePage"></yk-pagination>
    </div>

    <!-- 驳回理由弹窗 -->
    <!-- yk-modal 自带页脚的「确定」发出的事件名是 onSubmit，用 @submit 接不到（点了没反应）；
         页脚按钮和项目里其它弹窗一样放在 footer 插槽里自己绑 -->
    <yk-modal v-model="rejectShow" title="驳回笔记">
      <div class="reject-body">
        <yk-text>笔记：{{ rejecting?.title }}</yk-text>
        <yk-text-area v-model="rejectReason" placeholder="填写驳回理由（将展示给作者）" style="margin-top:12px;"></yk-text-area>
      </div>
      <template #footer>
        <yk-space>
          <yk-button @click="rejectShow = false">取消</yk-button>
          <yk-button type="primary" @click="doReject">确定</yk-button>
        </yk-space>
      </template>
    </yk-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { YkMessage } from '@yike-design/ui'
import { auditListApi, auditActionApi } from '../api/community'
import { fileUrl } from '../utils/env'
import { momentRel } from '../utils/moment'

const router = useRouter()

// 后台·内容审核（17 画板）：chips 三态 + 行式列表
const tabs = [
  { key: 0 as const, label: '待审核' },
  { key: 1 as const, label: '已通过' },
  { key: 2 as const, label: '已驳回' },
]
const tab = ref<0 | 1 | 2>(0)
const tabLabel = computed(() => tabs.find((t) => t.key === tab.value)?.label || '待审核')

const list = ref<any[]>([])
const total = ref(0)
const nowPage = ref(1)
const pageSize = 5

const rejectShow = ref(false)
const rejectReason = ref('')
const rejecting = ref<any>(null)

const imgSrc = (url: string) => fileUrl(url)

const getData = () => {
  auditListApi({ status: tab.value, pageSize, nowPage: nowPage.value }).then((res: any) => {
    if (res && res.code === 200) {
      list.value = res.data.list || []
      total.value = res.data.total || 0
    }
  })
}

const switchTab = (key: 0 | 1 | 2) => {
  if (tab.value === key) return
  tab.value = key
  nowPage.value = 1
  getData()
}

const pass = (a: any) => {
  auditActionApi({ id: a.id, status: 1 }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已通过，社区可见', type: 'success' })
      getData()
    } else {
      YkMessage({ message: res.message || '操作失败', type: 'error' })
    }
  })
}

const openReject = (a: any) => {
  rejecting.value = a
  rejectReason.value = ''
  rejectShow.value = true
}

const doReject = () => {
  if (!rejectReason.value.trim()) {
    YkMessage({ message: '请填写驳回理由', type: 'warning' })
    return
  }
  auditActionApi({ id: rejecting.value.id, status: 2, reason: rejectReason.value.trim() }).then((res: any) => {
    if (res && res.code === 200) {
      YkMessage({ message: '已驳回', type: 'success' })
      rejectShow.value = false
      getData()
    } else {
      YkMessage({ message: res.message || '操作失败', type: 'error' })
    }
  })
}

const preview = (id: number) => router.push({ path: '/note', query: { id } })
const changePage = (e: number) => {
  nowPage.value = e
  getData()
}

onMounted(getData)
</script>

<style lang="less" scoped>
@moyu-blue: #2B5AED;

.audit-view {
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

// chips：待审核 active 蓝底白字，其余灰底（画板 76x30 r999）
.audit-chips {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;

  .chip {
    height: 30px;
    padding: 0 18px;
    border: none;
    border-radius: 999px;
    background: #f0f2f5;
    color: rgba(30, 32, 37, 0.72);
    font-size: 15px;
    cursor: pointer;

    &--active {
      background: @moyu-blue;
      color: #fff;
      font-weight: 700;
    }
  }
}

// 每行：缩略图 160x108 + 标题/meta/简介 + 操作组，行间 1px 分隔线
.arow {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 24px 0;

  &--line {
    border-top: 1px solid rgba(30, 32, 37, 0.08);
  }

  &__thumb {
    width: 160px;
    height: 108px;
    border-radius: 6px;
    overflow: hidden;
    flex-shrink: 0;
    background: linear-gradient(135deg, #dee6ff 0%, #bccbff 100%);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  }

  &__main {
    flex: 1;
    min-width: 0;
  }

  &__title {
    font-size: 17px;
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__meta {
    margin-top: 9px;
    font-size: 14px;
    color: rgba(30, 32, 37, 0.48);
  }

  &__intro {
    margin-top: 9px;
    font-size: 14px;
    color: rgba(30, 32, 37, 0.64);
    line-height: 1.6;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__reason {
    margin-top: 9px;
    font-size: 14px;
    color: #fa5247;
  }

  &__ops {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-shrink: 0;
  }
}

// 画板按钮：预览 88x32 蓝8% r8；通过 64x30 绿12% r999；驳回 64x30 红10% r999
.btn-preview {
  width: 88px;
  height: 32px;
  border: none;
  border-radius: @radius-s;
  background: fade(@moyu-blue, 8%);
  color: @moyu-blue;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.btn-pass,
.btn-reject {
  width: 64px;
  height: 30px;
  border: none;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.btn-pass {
  background: rgba(31, 180, 162, 0.12);
  color: #1fb4a2;
}

.btn-reject {
  background: rgba(250, 82, 71, 0.1);
  color: #fa5247;
}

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
</style>
