<template>
  <view class="page">
    <!-- 筛选 -->
    <view class="tabs">
      <view
        v-for="t in tabs"
        :key="t.key"
        class="tab"
        :class="{ active: tab === t.key }"
        @click="switchTab(t.key)"
      >
        {{ t.label }}
      </view>
    </view>

    <view v-if="list.length === 0 && !loading" class="empty">这里还没有笔记～</view>
    <view
      v-for="n in list"
      :key="n.id"
      class="note-row"
      @click="goDetail(n.id)"
      @longpress="actions(n)"
    >
      <image v-if="n.cover" class="n-cover" :src="fileUrl(n.cover)" mode="aspectFill" />
      <view v-else class="n-cover empty" :class="'c' + (n.id % 4)"></view>
      <view class="n-main">
        <view class="n-title">{{ n.title }}</view>
        <view class="n-meta">
          <text class="status" :class="statusClass(n)">{{ statusText(n) }}</text>
          <text class="time">{{ shortDate(n.moment) }}</text>
        </view>
        <view v-if="n.audit_status === 2 && n.audit_reason" class="reject">
          驳回理由：{{ n.audit_reason }}
        </view>
      </view>
      <text class="n-arrow">›</text>
    </view>
    <view class="tip">长按可 置顶/删除</view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onLoad, onShow } from "@dcloudio/uni-app";
import { myNotesApi, deleteNoteApi, noteTopApi } from "@/api";
import { fileUrl } from "@/config";

const tabs = [
  { key: "all", label: "全部" },
  { key: "1", label: "已发布" },
  { key: "0", label: "待审核" },
  { key: "2", label: "已驳回" },
  { key: "drafts", label: "草稿" },
];
const tab = ref("all");
const list = ref<any[]>([]);
const loading = ref(false);

onLoad((opts: any) => {
  if (opts?.drafts === "1") tab.value = "drafts";
});

function shortDate(t: string) {
  return t ? String(t).slice(5, 16) : "";
}

async function load() {
  loading.value = true;
  try {
    const params: any = { pageSize: 50, nowPage: 1 };
    if (tab.value === "drafts") params.filter = "drafts";
    else if (tab.value !== "all") params.audit = Number(tab.value);
    const d = await myNotesApi(params);
    list.value = d.list || [];
  } finally {
    loading.value = false;
  }
}

function switchTab(key: string) {
  if (tab.value === key) return;
  tab.value = key;
  load();
}

function statusText(n: any): string {
  if (n.state === 0) return "草稿";
  if (n.visibility === 0) return "私密";
  if (n.audit_status === 0) return "待审核";
  if (n.audit_status === 2) return "已驳回";
  return "已发布";
}
function statusClass(n: any): string {
  const t = statusText(n);
  if (t === "已发布") return "ok";
  if (t === "已驳回") return "bad";
  return "pending";
}

function goDetail(id: number) {
  uni.navigateTo({ url: `/pages/detail/detail?id=${id}` });
}

function actions(n: any) {
  uni.showActionSheet({
    itemList: [n.is_top ? "取消置顶" : "置顶", "删除"],
    success: async (r) => {
      if (r.tapIndex === 0) {
        await noteTopApi({ id: n.id }).catch(() => {});
        load();
      } else if (r.tapIndex === 1) {
        uni.showModal({
          title: "删除笔记",
          content: `确定删除《${n.title}》吗？`,
          success: async (m) => {
            if (m.confirm) {
              await deleteNoteApi({ id: n.id });
              uni.showToast({ title: "已删除", icon: "none" });
              load();
            }
          },
        });
      }
    },
  });
}

onShow(() => {
  if (!uni.getStorageSync("token")) {
    uni.reLaunch({ url: "/pages/login/login" });
    return;
  }
  load();
});
</script>

<style scoped>
.page { padding: 16rpx 24rpx; }
.tabs { display: flex; gap: 32rpx; padding: 8rpx 0 20rpx; }
.tab {
  font-size: 26rpx;
  color: #8a8f99;
  padding: 8rpx 20rpx;
  border-radius: 999rpx;
  background: #fff;
}
.tab.active {
  color: #fff;
  font-weight: 600;
  background: #2b5aed;
}
.note-row {
  background: #fff;
  border-radius: 20rpx;
  padding: 20rpx;
  display: flex;
  align-items: center;
  margin-bottom: 16rpx;
}
.n-cover {
  width: 120rpx;
  height: 120rpx;
  border-radius: 16rpx;
  flex-shrink: 0;
}
.n-cover.empty.c0 { background: #ffe3df; }
.n-cover.empty.c1 { background: #dfe6ff; }
.n-cover.empty.c2 { background: #d6f4e8; }
.n-cover.empty.c3 { background: #fff0d6; }
.n-main { flex: 1; margin-left: 20rpx; min-width: 0; }
.n-title {
  font-size: 28rpx;
  font-weight: 600;
  color: #1e2025;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.n-meta { display: flex; align-items: center; margin-top: 12rpx; gap: 16rpx; }
.status { font-size: 20rpx; padding: 4rpx 16rpx; border-radius: 999rpx; }
.status.ok { background: #e8f7ee; color: #18a058; }
.status.pending { background: #fff7e6; color: #d48806; }
.status.bad { background: #fdecee; color: #f43f5e; }
.time { font-size: 20rpx; color: #b5bac2; }
.reject { font-size: 20rpx; color: #f43f5e; margin-top: 8rpx; }
.n-arrow { font-size: 36rpx; color: #b5bac2; margin-left: 12rpx; }
.empty { text-align: center; color: #8a8f99; font-size: 26rpx; padding: 120rpx 0; }
.tip { text-align: center; color: #b5bac2; font-size: 20rpx; padding: 24rpx 0 40rpx; }
</style>
