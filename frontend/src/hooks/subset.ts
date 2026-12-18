import {  ref,getCurrentInstance} from 'vue';
import {useSubsetStore} from '../store/subset'
import { useUserStore } from '../store/user'
import {addSubsetApi,subsetApi,deleteSubsetApi,updateSubsetApi,articleStateApi} from '../api'
import {useCode} from '../hooks/code'

export function useSubset(emits?:any){
  const {tackleCode}=useCode()

  //store
  const subsetStore = useSubsetStore();
  const userStore = useUserStore();

  // 新建分组内容
  const inputValue = ref<number|string>()

  // 当前选择
  const selected = ref<string>('-1all')

  // 选择切换
  const changeOption = (id:number|string,type:string)=>{
    if(id+type!=selected.value){
      selected.value=id+type
      emits('nowSubset',{id,type})
    }
  }

//获取分组
const rawSubset = (e:number)=>{
  let request = {
    token :userStore.token,
    classify:e,
  }
  subsetApi(request).then((res:any)=>{
    if(tackleCode(res.code, res.message)){
      // 接口返回 { count: 全部数量, uncategorized: 未分类数量, list: [{id,name,value,moment}] }
      subsetStore.data = res.data.list
      subsetStore.count=res.data.count
    }
  })
}

const proxy: any =getCurrentInstance()?.proxy

// 取消
function cancel(){
  inputValue.value=''
}

// 新建分组
function confirm(e:number){
  if(inputValue.value){
    let request = {
      token :userStore.token,
      value:{
        classify:e,
        subset_name:inputValue.value,
      }
    }
    addSubsetApi(request).then((res:any)=>{
      if(tackleCode(res.code, res.message)){
        let sub ={
          id:res.data,
          name:inputValue.value!,
          value:0,
        }
        subsetStore.data.push(sub)
        inputValue.value=''
        proxy.$message({type:'primary',message:'插入成功'})
      }
    })
  }else {
    proxy.$message({type:'warning',message:'请输入分组名称'})
  }
}

// 管理分组
const visible = ref<Boolean>(false)
const showModel = ()=>{
  visible.value=!visible.value
}
// 删除分组（分组里的内容会变成未分类）
const deleteSubset = (e: number | string) => {
  let request = {
    subsetId: e,
    token: userStore.token
  }
  deleteSubsetApi(request).then((res: any) => {
    if (tackleCode(res.code, res.message)) {
      // 前端数组静态删除
      subsetStore.data = subsetStore.data.filter(
        (obj: { value: any; id: number | string }) => {
          return obj.id !== e
        }
      )
      proxy.$message({ type: 'primary', message: '删除成功' })
    }
  })
}
// 修改分组名称（name 为表格里改后的那一行名称）
const updateSubset = (id: number | string, name: string | number | undefined) => {
  const subsetName = String(name ?? '').trim()
  if (!subsetName) {
    proxy.$message({ type: 'warning', message: '分组名称不能为空' })
    return
  }
  let request = {
    subsetId: id,
    subsetName,
    token: userStore.token,
  }
  updateSubsetApi(request).then((res:any)=>{
    if(tackleCode(res.code, res.message)){
      proxy.$message({ type:'primary', message:'修改成功'})
    }
  })
}

// 获取笔记不同状态下的数量
const state  = ref<{id:number,name:string,value:number}[]>([])
const getState=()=>{
  let request = {
    token :userStore.token,
  }
  articleStateApi(request).then((res:any)=>{
    if(tackleCode(res.code, res.message)){
      state.value = Array.isArray(res.data) ? res.data : (res.data.list || [])
    }
  })
}

  return {
    inputValue,
    selected,
    subsetStore,
    cancel,
    changeOption,
    rawSubset,
    confirm,
    visible,
    showModel,
    deleteSubset,
    updateSubset,
    getState,
    state,
  }
}
