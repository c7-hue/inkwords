<template>
  <div class="admin-overview">
    <top-title :is-search="false"/>
    <gather/>
    <PlatformStats/>
    <datas/>
  </div>
</template>

<script lang="ts" setup>
// 管理后台数据总览：平台指标 + 真实访问埋点图表
import TopTitle from '../components/bar/TopTitle.vue';
import gather from '../components/overview/gather.vue';
import PlatformStats from '../components/overview/PlatformStats.vue';
import datas from '../components/overview/datas.vue';
</script>

<style lang="less" scoped>
.admin-overview {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: @space-xl;
}
</style>
