<template>
  <view class="page">
    <view class="add-row">
      <input class="add-input" v-model="newName" placeholder="新建合集，如：宿舍美食" maxlength="20" />
      <view class="add-btn" @click="add">＋ 新建</view>
    </view>

    <view v-if="list.length === 0 && !loading" class="empty">还没有合集，建一个吧～</view>
    <view v-for="s in list" :key="s.id" class="row" @longpress="actions(s)">
      <image v-if="s.covers && s.covers[0]" class="cover" :src="fileUrl(s.covers[0])" mode="aspectFill" />
      <view v-else class="cover"></view>
      <view class="main">
        <view class="name">{{ s.name }}</view>
        <view class="count">{{ s.latest ? shortDate(s.latest) + " 更新" : "暂无笔记" }}</view>
      </view>
      <text class="arrow">›</text>
    </view>
    <view class="tip">长按可 改名/删除（组内笔记回到未分类）</view>
  </view>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { subsetApi, addSubsetApi, updateSubsetApi, deleteSubsetApi } from "@/api";
import { fileUrl } from "@/config";

const list = ref<any[]>([]);
const newName = ref("");
const loading = ref(false);

function shortDate(t: string) {
  return t ? String(t).slice(5, 10) : "";
}

async function load() {
  loading.value = true;
  try {
    const d = await subsetApi({ classify: 0 });
    list.value = Array.isArray(d) ? d : d.list || [];
  } finally {
    loading.value = false;
  }
}

async function add() {
  const value = newName.value.trim();
  if (!value) {
    uni.showToast({ title: "先写个合集名", icon: "none" });
    return;
  }
  try {
    await addSubsetApi({ value, classify: 0 });
    newName.value = "";
    load();
  } catch { /* 已提示 */ }
}

function actions(s: any) {
  uni.showActionSheet({
    itemList: ["改名", "删除"],
    success: (r) => {
      if (r.tapIndex === 0) {
        uni.showModal({
          title: "重命名合集",
          editable: true,
          placeholderText: s.value || s.name,
          success: async (m) => {
            if (m.confirm && m.content) {
              await updateSubsetApi({ id: s.id, value: m.content });
              load();
            }
          },
        });
      } else if (r.tapIndex === 1) {
        uni.showModal({
          title: "删除合集",
          content: `确定删除「${s.value || s.name}」吗？组内笔记将回到未分类。`,
          success: async (m) => {
            if (m.confirm) {
              await deleteSubsetApi({ id: s.id });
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
.page { padding: 24rpx; }
.add-row { display: flex; gap: 16rpx; margin-bottom: 24rpx; }
.add-input { flex: 1; background: #fff; border-radius: 16rpx; height: 80rpx; padding: 0 24rpx; font-size: 26rpx; }
.add-btn { background: #2b5aed; color: #fff; border-radius: 16rpx; padding: 0 32rpx; display: flex; align-items: center; font-size: 26rpx; font-weight: 600; }
.row { background: #fff; border-radius: 20rpx; padding: 24rpx; display: flex; align-items: center; margin-bottom: 16rpx; }
.cover { width: 72rpx; height: 72rpx; border-radius: 12rpx; background: #dfe6ff; }
.main { flex: 1; margin-left: 20rpx; }
.name { font-size: 28rpx; font-weight: 600; color: #1e2025; }
.count { font-size: 20rpx; color: #8a8f99; margin-top: 6rpx; }
.arrow { font-size: 36rpx; color: #b5bac2; }
.empty { text-align: center; color: #8a8f99; font-size: 26rpx; padding: 120rpx 0; }
.tip { text-align: center; color: #b5bac2; font-size: 20rpx; padding: 24rpx 0; }
</style>
