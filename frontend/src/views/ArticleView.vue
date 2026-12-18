<template>
  <div class="article-view">
    <TopTitle name="图文笔记" :isSearch="true" @search="search">
      <template #custom>
        <yk-button type="primary" @click="router.push('/editarticle')">
          <IconPlusOutline />
          写笔记
        </yk-button>
      </template>
    </TopTitle>
    <subset :classify="0" @nowSubset="nowSelect" v-show="!query"></subset>
    <div class="article-view__body">
      <ArticleView class="article-view__list" :state="nowState" :subsetId="nowSubset" :labelId="nowLabel" :searchTerm="searchTerm"></ArticleView>
      <labelView @nowlabel="nowLabelSelect"></labelView>
    </div>
  </div>
</template>

<script setup lang="ts">
import TopTitle from '@/components/bar/TopTitle.vue'
import Subset from '../components/subset/subset.vue'
import labelView from '../components/label/label.vue';
import ArticleView from '../components/article/article.vue';
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const nowState = ref<number|string>(-1)
const nowSubset = ref<number|string>(-1)
// 右侧标签栏筛选（-1 为全部；与分组/状态筛选可叠加）
const nowLabel = ref<number|string>(-1)

const nowSelect = (e:{id:number|string,type:string})=>{
  if(e.type=='state'){
    nowSubset.value=-1
    nowState.value=e.id
  }else if(e.type=='all'){
    nowState.value=-1
    nowSubset.value=-1
  }else if(e.type=='subset' || e.type=='exclude'){
    nowState.value=-1
    nowSubset.value=e.id
  }
}

const nowLabelSelect = (e:{id:number|string,type:string})=>{
  nowLabel.value = e.id
}

// 搜索
const searchTerm = ref<string>()
const query=ref<boolean>(false)
const search = (e:string)=>{
  searchTerm.value=e
  query.value = !!e
}
</script>

<style lang="less" scoped>
.article-view {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: @space-l;

  &__body {
    display: flex;
    gap: @space-l;
    align-items: flex-start;
  }

  &__list {
    flex: 1;
    min-width: 0;
  }
}
</style>
