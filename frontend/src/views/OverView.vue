<template>
  <div class="overview">
    <top-title :is-search="false"/>
    <gather/>
    <Comment height="516px"/>
  </div>
</template>

<script lang="ts" setup>
// Gather组件已通过unplugin-vue-components自动导入，无需手动导入
// 平台数据与访问图表已迁入独立管理后台 /admin/overview
import TopTitle from '../components/bar/TopTitle.vue';
import gather from '../components/overview/gather.vue';
import { Comment } from '../components/reply/index.ts'
</script>

<style lang="less" scoped>
.overview {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: @space-xl;
}
</style>
