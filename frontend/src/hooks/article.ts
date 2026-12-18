import { ref, getCurrentInstance  } from 'vue'
// 临时占位，moment 工具函数待补充
import { times } from '../utils/moment'
import { createArticleApi,updateArticleApi,articleApi,deleteArticleApi,gainArticleApi } from '../api/index'
import { useCode } from '../hooks/code'
import {useUserStore} from '../store/user'
import {useRouter} from 'vue-router'
import type { ArticleData } from '../utils/interface';
export function useArticle(){
  const proxy:any=getCurrentInstance()?.proxy
  const router=useRouter()  
  const userStore=useUserStore()
  const {tackleCode} = useCode()

  // 笔记ID
  const id = ref<number>()

  const articleData=ref()

  // 收取form内容
  const form=ref()
  const formData=(e:any)=>{
    form.value=e
  }

  // 收取editor内容
  const editors=ref()
  const editorData=(e:any)=>{
    editors.value=e
  }

  // 收取cover封面
  const cover = ref()
  const coverData=(e:any)=>{
    cover.value=e
  }

  // 发布笔记
  const nowMoment=ref()
  const submit=(e:number)=>{
  
    if(form.value && form.value.title&&!id.value){
      if(e==0){
      let nowTime=new Date()
      nowMoment.value=times(nowTime)
    }
    
      let value={
        ...form.value,
        ...{
          content:editors.value,
          state:e,
          moment:new Date()
        }
      }
      if(cover.value){
        value.cover=cover.value
      }
      let request={
        ...value,
        token:userStore.token
      }
      createArticleApi(request).then((res:any)=>{
        if(tackleCode(res.code, res.message)){
          if(e==0){
            id.value=res.data
            proxy.$message({ type:'primary', message:'保存成功'})
          }else if(e==1){
            proxy.$message({ type:'primary', message:'发布成功'})
            router.push('/')
          }
        }
      })  
    }else if(id.value){
      // 存在id说明已经保存过，更新
      let value={
        ...form.value,
        ...{
          content:editors.value,
          id:id.value,
          state:e,
        }
      }
      if(cover.value){
        value.cover=cover.value
      }
      let request={
        token:userStore.token,
        value,
      }
      updateArticleApi(request).then((res:any)=>{
        if(tackleCode(res.code, res.message)){
          if(e==0){
            proxy.$message({ type:'primary', message:'保存成功'})
          }else if(e==1){
            proxy.$message({ type:'primary', message:'发布成功'})
            router.push('/')
          }
        }
      })
    }else{
       proxy.$message({ type:'warning', message:'请输入标题'})

    }
  }

  // 获取笔记
const articleList = ref<ArticleData[]>([]);
// 笔记总数
const count = ref<number>(0);

const getData=(req:any)=>{
  return articleApi(req).then((res:any)=>{
    if(tackleCode(res.code, res.message)){
      // 接口返回 { data: { count, result } }；搜索由后端按 searchTerm 完成
      const data = res.data || {}
      count.value = typeof data.count === 'number' ? data.count : 0
      articleList.value = Array.isArray(data.result) ? data.result : []
    }
  }).catch((error:any)=>{
    console.error('API error:', error);
  })
}

// 删除笔记；resolve 是否删除成功，成功后由调用方重新拉取列表（保证分页总数正确）
const deleteArticle = (id: number) => {
  const request = {
    token: userStore.token,
    articleId: id,
  }
  return deleteArticleApi(request).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      proxy.$message({ type: 'primary', message: '删除完成' })
      return true
    }
    return false
  })
}

//获取笔记详情
const defaultArticle = ref()
const getArticleDetail = () => {
    let request = {
        token: userStore.token,
        articleId: id.value,
    }
    gainArticleApi(request).then((res: any) => {
        if (tackleCode(res.code, res.message)) {
            let content = res.data.content
            let cover = res.data.cover
            let formData = res.data
            delete formData.id
            delete formData.views
            delete formData.moment
            delete formData.content
            delete formData.state
            if(formData.label){
              // 标签在库里是逗号串；空串不能拆成一个空标签
              formData.label=String(formData.label).split(',').map((s: string) => s.trim()).filter(Boolean)
            }else{
              formData.label=[]
            }

            defaultArticle.value = [content, formData,cover]
        }
    })
}

  return {
    articleData,
    form,
    editors,
    submit,
    nowMoment,
    formData,
    defaultArticle,
    id,
    getArticleDetail,
    editorData,
    deleteArticle,
    createArticleApi,
    tackleCode,
    userStore,
    getData,
    articleList,
    count,
    cover,
    coverData,
     }  
}
