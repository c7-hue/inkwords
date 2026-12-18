<template>
  <!-- 页面容器用普通 flex 列：yk-space 默认 align=start 会让卡片按内容收缩、宽度参差 -->
  <div class="article">
    <articleItemView v-for="item in articleList" :key="item.id" :data="item" @delete="onDelete"
     @state="updateState" :searchTerm="props.searchTerm"/>
    <div class="empty" v-if="loaded && articleList.length === 0">
      <yk-empty description="这里还没有笔记，点右上角「写笔记」开始创作吧" type="secondary"></yk-empty>
    </div>
    <div class="pagination" v-show="count / props.pageSize > 1">
      <yk-pagination :total="count" size="m" @change="changePage" :default-page-size="props.pageSize" :current="request.nowPage"></yk-pagination>
    </div>
  </div>
</template>

<script setup lang="ts">
import {onMounted,ref,watch} from 'vue'
import { YkMessage } from '@yike-design/ui'
import articleItemView from './article-item.vue'
import { useArticle } from '../../hooks/article';
import {useUserStore} from '../../store/user'

const userStore=useUserStore()

const {getData,articleList,count,deleteArticle}=useArticle()

// 首次请求是否已返回（加载前不显示空状态，避免闪一下「暂无数据」）
const loaded=ref(false)

const props=defineProps({
  pageSize:{
    type:Number,
    default:6,//每页显示数量
  },
  subsetId:{
    default:-1,
    type:[Number,String],
  },
  state:{
    default:-1,
    type:[Number,String],
  },
  searchTerm:{
    default:'',
    type:String,
  },
  labelId:{
    default:-1,
    type:[Number,String],
  }
})

const request={
  token:userStore.token,
  pageSize:props.pageSize,
  nowPage:1,
  state:props.state,
  subsetId:props.subsetId,
  searchTerm:props.searchTerm,
  labelId:props.labelId,
  count:true,
  classify:0,
}

// 拉取列表，结束后才允许显示空状态
const fetchData=()=>{
  getData(request).then(()=>{
    loaded.value=true
  })
}

// 修改状态
const updateState=(e:{id:number,state:number})=>{
  articleList.value=articleList.value.map(item=>{
    if(item.id===e.id){
      item.state=e.state
      if(e.state===1){
        YkMessage({ message:'发布成功', type:'success'})
      }else{
        YkMessage({ message:'撤回成功', type:'success'})
      }
    }
    return item
  })
}

// 删除后重新拉取；当前页删空了就退回上一页
const onDelete=(id:number)=>{
  deleteArticle(id).then((ok)=>{
    if(!ok) return
    if(articleList.value.length<=1 && request.nowPage>1){
      request.nowPage-=1
    }
    request.count=true
    fetchData()
  })
}

// 翻页
const changePage=(e:number)=>{
  request.nowPage=e;
  request.count=true;
  fetchData();
}

watch(
  props,()=>{
    // 查询数据
    request.nowPage=1;
    request.pageSize=props.pageSize;
    request.state=props.state;
    request.subsetId=props.subsetId;
    request.searchTerm=props.searchTerm;
    request.labelId=props.labelId;
    request.count=true;
    request.classify=0;
    loaded.value=false
    fetchData()
  }
)

onMounted(()=>{//组件挂载时获取笔记
  fetchData()
})
</script>

<style lang="less" scoped>
 .article{
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: @space-xl;
}
 .pagination{
    padding:@space-s 0 @space-xl;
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
</style>
