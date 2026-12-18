<template>
  <div class="index-view">
  <!-- 左侧整栏：徽标 + 四入口双层菜单 + 用户卡 -->
  <sidebar-nav/>
   <router-view></router-view>
   </div>
</template>

<script lang="ts" setup>
import SidebarNav from '../components/bar/SidebarNav.vue';
</script>

<style lang="less" scoped>
.index-view{
  padding-top: 24px;
  padding-left: 224px; // 侧栏 200px + 内容区间隙 24px
  padding-right: 200px;
  padding-bottom: 64px;

  // 2026-12-17 移动端适配（修 C-02 横向溢出）：窄屏去掉双侧留白，侧栏隐藏（见 SidebarNav）
  @media (max-width: 768px) {
    padding: 12px 12px 48px;
  }
}
</style>
