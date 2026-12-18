"""RAG 检索质量评测(墨语版):30 条测试集,关键词基线 vs 手写向量 vs LangChain 向量.

用法(先在 .env 配好 embedding key,并跑过 backfill.py 回填手写版索引):
    python eval_rag.py                    # 三个引擎全跑,输出对比表
    python eval_rag.py --engine hand      # 只跑手写版(rag.py)
    python eval_rag.py --engine langchain # 只跑 LangChain 版(langchain_rag.py)

指标:
    hit@1 = Top-1 命中目标文章的比例
    hit@3 = Top-3 内命中目标文章的比例
基线为不走向量的朴素关键词重合度,用来证明向量检索的真实收益.
"""
import argparse

import db
import langchain_rag
import rag

# (问题, 目标文章 id)。问题按真实提问习惯写,口语化转述,不照抄文章标题;
# gold id 对应 aicreator 库里过审公开的 9 篇笔记(2026-11-30 按正文内容重建)
TESTSET = [
    # 1 毕设架构图
    ("毕设的架构图改了多少版才定下来", 1),
    ("导师对毕设选题提了什么要求", 1),
    ("审核和创作为什么要拆开成两个端", 1),
    ("前台和后台之间用什么连接", 1),
    # 2 wangEditor
    ("富文本编辑器最后选了哪个,为什么", 2),
    ("编辑器切换 tab 回来变空白怎么解决", 2),
    ("wangEditor 工具栏点了没反应是什么原因", 2),
    ("vite 冷启动时编辑器页面强制刷新怎么办", 2),
    # 3 ECharts
    ("ECharts 换一台机器打开页面白屏是怎么回事", 3),
    ("echarts 按需引入要注意什么", 3),
    ("白屏的根因是图表组件还是构建工具", 3),
    # 4 审核流
    ("笔记的审核状态有哪几种", 4),
    ("笔记被驳回之后作者能看到理由吗", 4),
    ("私密笔记需要审核吗", 4),
    ("管理员自己发的内容要不要审核", 4),
    # 5 RAG
    ("RAG 的中文全称是什么", 5),
    ("RAG 拆开是哪三步", 5),
    ("大模型怎么知道我上周写的笔记内容", 5),
    ("RAG 效果上限取决于什么", 5),
    # 6 图书馆
    ("学校里哪里适合写代码", 6),
    ("为什么喜欢在图书馆四楼写代码", 6),
    ("写代码眼睛酸了有什么办法", 6),
    # 7 SQL 隐式转换
    ("统计真实用户的 SQL 为什么结果不对", 7),
    ("varchar 和数字比较会发生什么", 7),
    ("MySQL 隐式转换对索引有什么影响", 7),
    # 8 宿舍养猫
    ("宿舍不能养猫作者是怎么解决的", 8),
    ("为什么把猫的照片设成桌面壁纸", 8),
    # 9 鸡公煲
    ("东门新开的鸡公煲两个人吃了多少钱", 9),
    ("鸡公煲点什么辣度比较合适", 9),
    ("鸡公煲几点去不用排队", 9),
]

BASELINE_TOP_K = 5
EVAL_TOP_K = 3


def keyword_score(query, chunk):
    """朴素基线:查询里的字符在分块中出现的比例(去重后),不依赖任何模型."""
    chars = {c for c in query if not c.isspace()}
    if not chars:
        return 0.0
    hit = sum(1 for c in chars if c in chunk)
    return hit / len(chars)


def search_baseline(query, all_rows, top_k):
    scored = sorted(
        (
            {"article_id": row["article_id"], "score": keyword_score(query, row["content"])}
            for row in all_rows
        ),
        key=lambda item: item["score"],
        reverse=True,
    )
    return scored[:top_k]


def hit_at_k(results, gold_id, k):
    return any(item["article_id"] == gold_id for item in results[:k])


def search_hand(question, rows, top_k):
    return rag.search_relevant_chunks(question, rows, top_k=top_k, min_score=0.0)


def search_langchain(question, _rows, top_k):
    return langchain_rag.search_relevant_chunks(question, top_k=top_k, min_score=0.0)


def evaluate(name, search_fn, rows, show_lines=True):
    hit1 = hit3 = 0
    misses = []
    for question, gold in TESTSET:
        hits = search_fn(question, rows, BASELINE_TOP_K)
        r1, r3 = hit_at_k(hits, gold, 1), hit_at_k(hits, gold, EVAL_TOP_K)
        hit1 += r1
        hit3 += r3
        if show_lines:
            top1 = hits[0] if hits else {"article_id": -1, "score": 0.0}
            mark = "OK " if r3 else "MISS"
            print(f"  [{mark}] {question[:24]:<26} 目标#{gold:<2} top1#{top1['article_id']}({top1['score']:.3f})  @1={int(r1)} @3={int(r3)}")
        if not r3:
            misses.append(question)
    total = len(TESTSET)
    print(f"  => {name:<12} hit@1 {hit1}/{total} = {hit1/total:.0%}   hit@3 {hit3}/{total} = {hit3/total:.0%}")
    if misses:
        for question in misses:
            print(f"     未命中(前3): {question}")
    return hit1, hit3


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--engine", choices=["hand", "langchain", "both"], default="both")
    args = parser.parse_args()

    rows = db.fetch_all_embeddings()
    print(f"MySQL 索引中共 {len(rows)} 个分块(手写版);测试集 {len(TESTSET)} 条\n")

    print("----- 基线:朴素关键词 -----")
    evaluate("关键词基线", search_baseline, rows, show_lines=False)

    if args.engine in ("hand", "both"):
        print("\n----- 手写版(rag.py 滑窗分块) -----")
        evaluate("手写向量", search_hand, rows)

    if args.engine in ("langchain", "both"):
        print("\n----- LangChain 版(RecursiveCharacterTextSplitter,首次会重建内存索引) -----")
        evaluate("LangChain", search_langchain, rows)


if __name__ == "__main__":
    main()
