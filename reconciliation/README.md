# 发票与回款核对助手 · v0.3.1

[下载离线试用包](https://github.com/BarryZhong1/O2C-Sql-Analytics-Database/raw/refs/heads/main/reconciliation/downloads/O2C-Trial.zip) · [查看 51 秒中文演示](https://github.com/BarryZhong1/O2C-Sql-Analytics-Database/raw/refs/heads/main/reconciliation/downloads/O2C-Walkthrough.mp4) · [场景清单](SCENARIOS.md) · [Development log &amp; evidence](DEVELOPMENT.md)

把发票台账、银行回款和可选的订单渠道表放在一起，找出可核平的发票和需要人工确认的流水。浏览器在本地完成计算。报告含原始行号、异常原因、各渠道未收及超收金额。所有示例均为合成数据。

## 用三分钟复核一笔账

1. 解压试用包，断网后在桌面浏览器打开 `O2C-Check.html`。打开「校验来源行数和原始金额」，按顺序填 8、10、14200、12640。截止日选 2026-11-30，点击「开始核对」。
2. 在发票余额中查 F002。1,600 元与 2,000 元两笔到账可核平一张 3,600 元发票。查 F007，金额虽为 700 元，但付款人 C99 与发票客户 C07 不同。查 R06，确认重复流水的两行都保留。
3. 核验计入回款 7,200 元、未收 4,600 元（含逾期 1,600 元）及超收 100 元。两张待复核票未计入余额。经销未收 3,000 元，对应 F004 尚未到期。
4. 导出发票、回款和渠道明细，按源行复核。将原始发票总额改成 14200.01 再运行，页面应停止计算。点「恢复样例」重置。

## 数据准备

| 文件 | 每行的含义 | 输入约束 |
|---|---|---|
| [发票](samples/invoices.csv) | 一张发票 | 票号唯一，订单号可重复 |
| [回款](samples/payments.csv) | 一笔银行入账 | 流水号唯一，付款客户须有银行侧依据，多笔可对应同票 |
| [渠道](practice/channels.csv) | 一张订单的渠道 | 缺失归入未映射，冲突阻断导入 |

单一核算主体，人民币。使用 UTF-8 CSV 或含表头的制表符文本。可从 Excel/WPS 粘贴。单表最多 50,000 行、12 MB。请按文本保留编号前导零。金额按元输入，正数且小于一亿元，最多两位小数。日期用 YYYY-MM-DD。仅支持模板列和已定义别名。

- 先核实完整期间、实际到账、收支方向、冲销及作废状态。不能删掉状态字段就直接重试。真实数据试用须先取得数据所有者批准并脱敏。
- 重复流水、客户不符等异常会让关联发票暂停计算。未能唯一关联发票的流水单列。同日同金额不同流水号会计入并提示核验银行凭证。
- 退款、预收、跨票合并支付、外币、手续费及复杂期初余额交人工处理。控制数相符仍可能存在等额替换。不得根据初筛结果自动核销、记账或催款。
- 请勿将真实发票、银行信息或客户数据放入该公开仓库、Issue 或测试报告。导出副本须按单位要求自行保管和清理。

## 试用验收

让一名首次使用者在目标 Mac 断网操作。15 分钟内独立解释 R06 和 F007 并导出 18/18 行。检查通过后，用 A、B 两组反向安排手工和工具核对顺序，记录准备、核对、纠错、导出四个环节的实际耗时。可下载 [离线计时表](acceptance/Pilot-Timing.html) 在浏览器打开。发生误判结清、漏行、未解释差额或意外外发时立即暂停。企业收益和目标 Mac 上的实测结果仍待验证。

## Run it locally

The [single HTML file](../agent/app/static/O2C-Check.html) runs directly in a desktop browser. The ZIP also includes two templates and a one-page Chinese guide. The FastAPI home page links to `GET /reconcile`, which serves the same file. Calculations stay in the browser. No LLM or server is needed for the standalone app.

From this directory, use Node.js 24 and Python 3.12+ for the core checks. The full browser suite additionally uses Playwright 1.62.1, Chromium and the [Python packages](tools/qa-versions.txt). Set `CHROME` to a local Chromium executable if needed. The service runs on loopback in mock mode with in-memory SQLite.

```bash
bash Run-Checks.command
# Optional full regression and browser checks
bash tools/regression.sh
# Optional read-only service at http://127.0.0.1:8000/reconcile
bash Start-Local.command
```

For a manual export check, replace the two file paths below with untouched CSVs. Use the sample cutoff above. [Batch B](practice/B/) and [batch C](practice/C/) use the same cutoff with no channel map.

```bash
node practice/grade.cjs A path/to/invoices-export.csv path/to/payments-export.csv
```

The [MySQL export template](bridge/export_mysql.sql) deliberately leaves currency and bank payer identity unconfirmed. Validate these independently and reconcile source totals before an approved pilot. The [SQL rehearsal](practice/d4.sql) uses a read-only SQLite database.
