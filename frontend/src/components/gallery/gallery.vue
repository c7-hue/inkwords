<template>
  <div class="gallery">
    <div class="gallery__content">
      <div class="gallery__content__files">
        <galleryItemView v-for="item in articleList" :key="item.id" :data="item" @delete="onDelete"
          :searchTerm="props.searchTerm" />
      </div>
    </div>
    <div class="empty" v-if="loaded && articleList.length === 0">
      <yk-empty description="这里还没有图集，点右上角「写图集」记录一组照片吧" type="secondary"></yk-empty>
    </div>
    <div class="pagination" v-show="count / request.pageSize > 1">
      <yk-pagination :total="count" size="m" @change="changePage" :default-page-size="request.pageSize"
        :current="request.nowPage"></yk-pagination>
    </div>
  </div>
</template>

<script setup lang="ts">
import galleryItemView from './gallery-item.vue'
import { onMounted, ref, watch } from 'vue'
import { useArticle } from '../../hooks/article';
import { useUserStore } from '../../store/user'

const userStore = useUserStore()

const { getData, articleList, count, deleteArticle } = useArticle()

// 首次请求是否已返回（加载前不显示空状态，避免闪一下「暂无数据」）
const loaded = ref(false)

const props = defineProps({
  pageSize: {
    type: Number,
    default: 12,//每页显示数量
  },
  subsetId: {
    default: -1,
    type: [Number, String],
  },
  searchTerm: {
    default: '',
    type: String,
  }
})

const request = {
  token: userStore.token,
  pageSize: props.pageSize,
  nowPage: 1,
  state: -1,
  subsetId: props.subsetId,
  searchTerm: props.searchTerm,
  count: true,
  classify: 1,
}

// 拉取列表，结束后才允许显示空状态
const fetchData = () => {
  getData(request).then(() => {
    loaded.value = true
  })
}

// 删除后重新拉取；当前页删空了就退回上一页
const onDelete = (id: number) => {
  deleteArticle(id).then((ok) => {
    if (!ok) return
    if (articleList.value.length <= 1 && request.nowPage > 1) {
      request.nowPage -= 1
    }
    request.count = true
    fetchData()
  })
}

// 翻页
const changePage = (e: number) => {
  request.nowPage = e;
  request.count = true;
  fetchData();
}

watch(
  props, () => {
    request.nowPage = 1;
    request.pageSize = props.pageSize;
    request.subsetId = props.subsetId;
    request.searchTerm = props.searchTerm;
    request.count = true;
    request.classify = 1;
    loaded.value = false
    fetchData()
  }
)

onMounted(() => {//组件挂载时获取图集
  fetchData()
})
</script>

<style lang="less" scoped>
 .gallery{
  width: 100%;
  background: @bg-color-l;
  padding:32px 24px 24px;
  border-radius: @radius-m;
  box-sizing: border-box;

  &__content{
    display: block;
    width: 100%;
    &__files{
      display: grid;
      grid-template-columns: repeat(auto-fill, 238px);// 自动填充列数，每列固定 238px，卡片宽度一致
      row-gap: 32px;// 行间距为32px
      column-gap: 24px;// 列间距为24px
      justify-content: center;// 列整体居中，避免右侧留白
    }

  }

 .pagination{
    padding:@space-s 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    width: 100%;
  }
  .empty{
    height: 400px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
  }
 }
</style>
