<template>
  <div class="diary">
    <div class="diary__list">
      <diaryItemView v-for="item in diaryList" :key="item.id" :data="item" :searchTerm="props.searchTerm" @delete="deleteDiary"></diaryItemView>
    </div>
    <div class="pagination" v-show="count/props.pageSize > 1">
      <yk-pagination :total="count" size="m" @change="changePage" :default-page-size="props.pageSize"></yk-pagination>
    </div>
    <div class="empty" v-show="loaded && count==0">
      <yk-empty description="还没有随笔，在右侧写下第一篇吧" type="secondary"></yk-empty>
    </div>
  </div>
</template>

<script setup lang="ts">
import type {DiaryDate } from '../../utils/interface';
import {ref,onMounted,getCurrentInstance,watch} from 'vue'
import diaryItemView from './diary-item.vue'
import {useCode} from '../../hooks/code'
import {useUserStore} from '../../store/user'
import {diaryApi,deleteDiaryApi} from '../../api/index'

const userStore = useUserStore()

const {tackleCode}=useCode()

const proxy:any=getCurrentInstance()?.proxy

type DiaryProps={
  pageSize:number,
  searchTerm?:string,
}

const props=withDefaults(defineProps<DiaryProps>(),{
  pageSize:3,
})

const request={
  token:userStore.token,
  pageSize:props.pageSize,
  nowPage:1,
  searchTerm:props.searchTerm,
  count:true,
}

// 随笔列表
const diaryList = ref<DiaryDate[]>([]);
// 总数
const count = ref<number>(0);
// 首次请求是否已返回（避免加载前闪一下空状态）
const loaded = ref(false)

const getData = (e: boolean) => {
  request.count = e

  diaryApi(request).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      if (e) {
        count.value = res.data.count
      }
      diaryList.value = Array.isArray(res.data.list) ? res.data.list : []
      loaded.value = true
    }
  })
}

// 新发布一篇后由父组件调用：重新拉取，保证排序和总数正确
const refresh = () => {
  request.nowPage = 1
  getData(true)
}

// 删除
const deleteDiary = (e: number) => {
  const payload = {
    token: userStore.token,
    diaryId: e,
  }
  deleteDiaryApi(payload).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      // 当前页删空了就退回上一页
      if (diaryList.value.length === 1 && request.nowPage > 1) {
        request.nowPage -= 1
      }
      getData(true)
      proxy.$message({ type: 'primary', message: '删除完成' })
    }
  })
}

// 翻页
const changePage=(e:number)=>{
  request.nowPage=e;
  getData(false);
}

watch(
  // 监听搜索关键词变化
  ()=>props.searchTerm,
  (e?:string)=>{
    request.nowPage=1;
    request.searchTerm=e;
    getData(true);
  }
)

onMounted(()=>{
  getData(true)
})

defineExpose({ refresh })
</script>

<style lang="less" scoped>
 .diary{
  width: 100%;

  &__list{
    display: flex;
    flex-direction: column;
    gap: @space-xl;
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
