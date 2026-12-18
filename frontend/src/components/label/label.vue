<template>
  <div class="label">
    <div class="label__title">
      <yk-title :level="4" style="margin:0;">标签</yk-title>
      <!-- 标签全站共用，只有管理员能新建/删除 -->
      <yk-space style="flex:none" v-if="userStore.role === 1">
        <yk-popconfirm
        title="新建标签" @cancel="cancel" trigger="click" @confirm="confirm" placement="bottom">
          <yk-text type="primary">
            <IconCirclePlusOutline style="margin-right: 4px;"/>新建
          </yk-text>
          <template #content>
            <div style="margin: 8px 4px 16px;"> <!--上  左右  下  -->
            <yk-input show-counter :limit="20" placeholder="请输入..." style="width: 208px" v-model="inputValue"/>
            </div>
          </template>
        </yk-popconfirm>
        <yk-text type="primary" @click="showModel">
            <IconSettingsOutline style="margin-right: 4px;"/>管理标签
          </yk-text>
      </yk-space>
    </div>
    <yk-space wrap size="s"> <!--wrap可以换行 -->
      <yk-tag :class="{'label__menu--selected':selected==='-1label'}" @click="changeOption(-1,'label', emits)">
        全部
      </yk-tag>
      <yk-tag v-for="item in label" :key="item.id"
      :class="{'label__menu--selected':selected===item.id+'label'}" @click="changeOption(item.id,'label', emits)">
        {{ item.label_name }}
      </yk-tag>
    </yk-space>
    <yk-modal v-model="visible" title="管理标签">
      <label-manage :label="label" @deletelabel="handleDeleteLabel"></label-manage>
      <template #footer>
        <yk-button @click="showModel">确定</yk-button>
      </template>
    </yk-modal>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import {useLabel} from '../../hooks/label'
import { useUserStore } from '../../store/user'

const userStore = useUserStore()
const {showModel,label,rawlabel,cancel,confirm,inputValue,visible,selected,changeOption,deleteLabel}=useLabel()

const emits=defineEmits(['nowlabel'])

// 处理删除标签
const handleDeleteLabel = (id: number | string) => {
  deleteLabel(id)
}

onMounted(()=>{//当组件第一次显示到页面上时，自动执行 rawlabel() 拉取全站标签
  rawlabel()
})

</script>

<style lang="less" scoped>
.label{
  padding:@space-l @space-xl;
  border-radius: @radius-m;
  background-color: @bg-color-l;
  width: 280px;
  flex: none;
  box-sizing: border-box;

  &__title{
    display: flex;//flex布局
    justify-content: space-between;//第一个子元素靠最左边  最后一个子元素靠最右边
    align-items: center;//垂直居中
    margin-bottom: @space-l;//标签和操作按钮之间的间距是16
  }

  .yk-tag{
    cursor: pointer;
  }
}
.label__menu--selected{
  color: @pcolor;
  border-color: @pcolor;
  background: @pcolor-1;
}
</style>
