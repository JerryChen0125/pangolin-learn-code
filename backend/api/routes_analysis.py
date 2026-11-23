# backend/api/routes_analysis.py
import os
import json
import asyncio
from fastapi import APIRouter, HTTPException, Depends
from api.dependencies import get_current_user
from openai import AsyncOpenAI
import core.database as db
from agents.prompts import ANALYSIS_SYSTEM_PROMPT
from utils.ast_analyzer import analyze_c_code 

router = APIRouter(tags=["Analysis"])
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY", "your_key_here"))

@router.get("/api/user/analysis/{level_id}")
async def get_personal_learning_report(level_id: int, user_id: int = Depends(get_current_user)):
    uid = user_id
    pool = await db.get_async_db_connection()
    
    try:
        # ==========================================
        # 1. 檢查快取與取得錯誤紀錄
        # 查完立即釋放 DB connection
        # ==========================================
        async with pool.acquire() as conn:
            cache_query = """
                SELECT analysis_data, last_updated
                FROM analysis_cache
                WHERE user_id = $1 AND level_id = $2
            """
            cache_record = await conn.fetchrow(cache_query, uid, level_id)

            # 第一次通關的時間；尚未通關為 None
            first_pass_at = await conn.fetchval(
                """
                SELECT MIN(created_at) FROM submission_logs
                WHERE user_id = $1
                  AND level_id = $2
                  AND status = 'correct'
                """,
                uid,
                level_id
            )

            if cache_record:
                last_updated = cache_record['last_updated']

                # 比較在 SQL 內做：last_updated 是 timestamp、created_at 是 timestamptz，
                # 直接在 Python 比較會因時區型別不同而出錯。
                change_query = """
                    SELECT
                        COUNT(*) FILTER (
                            WHERE status = 'error'
                              AND created_at > $3
                        ) AS new_errors,

                        -- 快取產生後才第一次通關 → 需要重新生成（改成恭喜通關的內容）。
                        -- 只看「第一次」通關，之後重複通關不會一直重新呼叫 AI。
                        COALESCE(
                            MIN(created_at) FILTER (WHERE status = 'correct') > $3,
                            FALSE
                        ) AS passed_after_cache
                    FROM submission_logs
                    WHERE user_id = $1
                      AND level_id = $2
                """
                changes = await conn.fetchrow(
                    change_query,
                    uid,
                    level_id,
                    last_updated
                )
                new_errors_count = changes['new_errors']
                passed_after_cache = changes['passed_after_cache']

                if new_errors_count == 0 and not passed_after_cache:
                    cached_data = json.loads(cache_record['analysis_data'])

                    # 相容舊版快取，只回傳溫馨建議，不補查教材或回傳能力評分。
                    return {"summary": cached_data["summary"]}

            # Cache Miss，取得最近 5 筆錯誤
            log_query = """
                SELECT code, error_message FROM submission_logs 
                WHERE user_id = $1 AND level_id = $2 AND status = 'error'
                ORDER BY created_at DESC LIMIT 5
            """
            logs = await conn.fetch(log_query, uid, level_id)

        # 到這裡 DB connection 已經歸還 pool

        if not logs:
            return {
                "status": "no_data",
                "message": "目前還沒有失敗紀錄，繼續保持喔！"
            }

        # ==========================================
        # 2. AST 與 Prompt 處理
        # 不需要 DB connection
        # ==========================================
        latest_code = logs[0]['code']
        ast_report = analyze_c_code(latest_code)

        pass_status = (
            "學生已經通關這一關（以下是通關前後的失敗紀錄）。"
            if first_pass_at is not None
            else "學生尚未通關這一關。"
        )

        system_prompt = ANALYSIS_SYSTEM_PROMPT.format(
            level_id=level_id,
            pass_status=pass_status,
            error_history="\n".join([
                f"- {l['error_message']}"
                for l in logs
                if l['error_message']
            ]),
            latest_code=latest_code
        )

        # 將 AST 報告附加到 Prompt 尾端
        system_prompt += f"\n\n【AST 語法樹靜態分析報告】\n{ast_report}"

        # ==========================================
        # 3. 呼叫 AI
        # 等待 OpenAI 期間不占 DB connection
        # ==========================================
        response = await client.chat.completions.create(
            model="gpt-5.4-mini",
            messages=[
                {
                    "role": "user",
                    "content": system_prompt
                }
            ],
            response_format={"type": "json_object"}
        )
        
        report_data = {
            "summary": json.loads(
                response.choices[0].message.content
            )["summary"]
        }

        total_tokens = (
            response.usage.total_tokens
            if response.usage
            else 0
        )

        # ==========================================
        # 4. 寫入 Token 紀錄與分析快取
        # 真正需要 DB 時才重新取得 connection
        # ==========================================
        async with pool.acquire() as conn:
            try:
                await conn.execute(
                    "INSERT INTO api_token_logs (user_id, level_id, feature_name, model_used, total_tokens) VALUES ($1, $2, $3, $4, $5)",
                    uid,
                    level_id,
                    "learning_analysis",
                    "gpt-5.4-mini",
                    total_tokens
                )
            except Exception as db_err:
                print(f"⚠️ Token 紀錄寫入失敗 (Learning Analysis): {db_err}")

            # 更新文字建議快取
            upsert_query = """
                INSERT INTO analysis_cache (
                    user_id,
                    level_id,
                    analysis_data,
                    last_updated
                )
                VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
                ON CONFLICT (user_id, level_id)
                DO UPDATE SET
                    analysis_data = EXCLUDED.analysis_data,
                    last_updated = CURRENT_TIMESTAMP;
            """

            await conn.execute(
                upsert_query,
                uid,
                level_id,
                json.dumps(report_data)
            )

        return report_data

    except Exception as e:
        print(f"分析 API 錯誤: {e}")
        raise HTTPException(
            status_code=500,
            detail="分析功能暫時維護中"
        )

# ==========================================
# 2. 錯誤時光機 API
# 每一筆 submission 的 AI 診斷只產生一次並寫入 DB。
# ==========================================


# 最多同時跑 3 個錯誤分析，避免第一次開啟舊關卡時瞬間送出過多 API 請求。
_error_analysis_semaphore = asyncio.Semaphore(3)

RESULT_TYPE_LABELS = {
    "accepted": "通關成功",
    "compile_error": "編譯錯誤",
    "compile_timeout": "編譯逾時",
    "runtime_error": "執行期錯誤",
    "wrong_answer": "答案錯誤",
    "time_limit_exceeded": "執行逾時",
    "security_violation": "平台限制",
    "system_error": "系統錯誤"
}

# 這些不是學生一般的程式觀念錯誤，不需要浪費 AI Token。
NO_AI_RESULT_TYPES = {
    "security_violation",
    "compile_timeout",
    "system_error"
}


def _decode_jsonb(value):
    if value is None:
        return None

    if isinstance(value, str):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return None

    return value


def _infer_legacy_result_type(status: str, error_message: str) -> str:
    """
    舊 submission 沒有 result_type。
    第一次進 analysis 時，先依原本 Judge 訊息補回大分類。
    """
    if status == "correct":
        return "accepted"

    message = error_message or ""

    if "安全攔截" in message or "Security Violation" in message:
        return "security_violation"

    if "編譯超時" in message:
        return "compile_timeout"

    if "編譯錯誤" in message or "Compile Error" in message:
        return "compile_error"

    if "執行時期錯誤" in message or "Runtime Error" in message:
        return "runtime_error"

    if "答案錯誤" in message or "Wrong Answer" in message:
        return "wrong_answer"

    if "執行逾時" in message or "Time Limit Exceeded" in message:
        return "time_limit_exceeded"

    return "system_error"


def _build_static_analysis(result_type: str, error_message: str) -> dict:
    """
    不需要 AI 的錯誤直接由系統產生診斷。
    """
    category = RESULT_TYPE_LABELS.get(result_type, "未知錯誤")

    if result_type == "security_violation":
        return {
            "category": category,
            "subtype": "platform_restriction",
            "simplified": "使用了平台禁止的系統功能",
            "hint": error_message or "請改用本關允許的 C 語言功能。"
        }

    if result_type == "compile_timeout":
        return {
            "category": category,
            "subtype": "compile_timeout",
            "simplified": "程式編譯時間超過系統限制",
            "hint": "請檢查程式是否包含會造成編譯器異常負載的內容。"
        }

    return {
        "category": category,
        "subtype": "system_error",
        "simplified": "判題服務發生異常",
        "hint": "這不一定是程式本身的問題，請稍後重新提交；若持續發生請回報管理員。"
    }


ERROR_ANALYSIS_PROMPT = """
你是一位 C 語言程式教學助教。

系統已經由 Judge 客觀判定此次提交的錯誤大類。
你不能修改或重新判斷大類，只需要分析這個大類底下更具體的問題。

你會收到：
1. 關卡資訊
2. 學生當次提交的程式碼
3. Judge 判定的 result_type
4. 原始錯誤訊息
5. Judge 的結構化測資資訊（如果存在）

【任務】
根據實際證據找出學生最可能的具體錯誤，並提供教學提示。

【嚴格規則】
1. 不得提供完整正確程式碼。
2. 不得修改 Judge 已確定的錯誤大類。
3. 若證據不足，不可以猜測，subtype 請使用 "unknown"。
4. Wrong Answer 時，要比較題目要求、程式碼、輸入、預期輸出與實際輸出。
5. Runtime Error 時，不得因為沒有 stderr 就自行斷言一定是某種記憶體錯誤。
6. Time Limit Exceeded 不代表一定是死迴圈，也可能是演算法或迴圈效率問題。
7. hint 只能提供修正方向，不要直接把本題完整答案告訴學生。
8. subtype 使用簡短的英文 snake_case，例如 missing_semicolon、undeclared_variable、incorrect_operator。
9. simplified 使用簡短白話中文描述。
10. 只能輸出純 JSON，不要加入 Markdown。

輸出格式：
{
    "subtype": "missing_semicolon",
    "simplified": "某個敘述結尾缺少分號",
    "hint": "檢查編譯器指出位置的前一行，確認敘述是否正確結束。"
}
"""


async def _generate_error_analysis(row: dict, level_info: dict, result_type: str):
    """
    產生單一 submission 的 AI 教學診斷。
    回傳 (analysis, token_count)
    """
    category = RESULT_TYPE_LABELS.get(result_type, "未知錯誤")

    if result_type in NO_AI_RESULT_TYPES:
        return _build_static_analysis(
            result_type,
            row.get("error_message") or ""
        ), 0

    judge_data = _decode_jsonb(row.get("judge_data")) or {}

    payload = {
        "level": {
            "level_id": level_info.get("level_id"),
            "title": level_info.get("title"),
            "description": level_info.get("description"),
            "input_description": level_info.get("input_description"),
            "output_description": level_info.get("output_description")
        },
        "submission": {
            "result_type": result_type,
            "result_label": category,
            "code": (row.get("code") or "")[:6000],
            "error_message": (row.get("error_message") or "")[:2000],
            "judge_data": judge_data
        }
    }

    async with _error_analysis_semaphore:
        response = await client.chat.completions.create(
            model="gpt-5.4-mini",
            messages=[
                {
                    "role": "system",
                    "content": ERROR_ANALYSIS_PROMPT
                },
                {
                    "role": "user",
                    "content": json.dumps(
                        payload,
                        ensure_ascii=False
                    )
                }
            ],
            response_format={"type": "json_object"}
        )

    parsed = json.loads(response.choices[0].message.content)

    analysis = {
        # category 不給 AI 決定，避免模型把大分類改掉。
        "category": category,
        "subtype": parsed.get("subtype") or "unknown",
        "simplified": parsed.get("simplified") or "目前無法確定具體原因",
        "hint": parsed.get("hint") or "請依照判題訊息逐步檢查程式。"
    }

    total_tokens = (
        response.usage.total_tokens
        if response.usage
        else 0
    )

    return analysis, total_tokens


async def _process_timeline_row(row: dict, level_info: dict):
    """
    處理單一提交紀錄。

    已經有 error_analysis：
        直接使用 DB，不再呼叫 AI。

    沒有 error_analysis：
        第一次才分析，成功後寫回 DB。
    """
    result_type = (
        row.get("result_type")
        or _infer_legacy_result_type(
            row.get("status"),
            row.get("error_message") or ""
        )
    )

    cached_analysis = _decode_jsonb(
        row.get("error_analysis")
    )

    # 已經成功分析過，就永久沿用原本分析結果。
    if (
        row.get("status") == "error"
        and cached_analysis
    ):
        return {
            "result_type": result_type,
            "analysis": cached_analysis,
            "needs_save": False,
            "tokens": 0
        }

    if row.get("status") != "error":
        return {
            "result_type": result_type,
            "analysis": None,
            "needs_save": False,
            "tokens": 0
        }

    try:
        analysis, tokens = await _generate_error_analysis(
            row,
            level_info,
            result_type
        )
    except Exception as e:
        print(
            f"錯誤時光機 AI 分析失敗 "
            f"(submission_id={row.get('submission_id')}): {e}"
        )

        analysis = {
            "category": RESULT_TYPE_LABELS.get(
                result_type,
                "未知錯誤"
            ),
            "subtype": "unknown",
            "simplified": "助教暫時無法解析這次錯誤",
            "hint": "請先依照原始判題訊息檢查程式。"
        }

        # AI 呼叫失敗時不要標成完成版本，
        # 讓之後重新進入頁面還有機會再分析。
        return {
            "result_type": result_type,
            "analysis": analysis,
            "needs_save": False,
            "tokens": 0
        }

    return {
        "result_type": result_type,
        "analysis": analysis,
        "needs_save": True,
        "tokens": tokens
    }


@router.get("/api/user/timeline/{level_id}")
async def get_level_timeline(
    level_id: int,
    user_id: int = Depends(get_current_user)
):
    pool = await db.get_async_db_connection()

    try:
        # ==========================================
        # 1. 一次取得關卡資料與最近提交
        # 查完立即釋放 DB connection
        # ==========================================
        async with pool.acquire() as conn:
            level_row = await conn.fetchrow(
                """
                SELECT
                    level_id,
                    title,
                    description,
                    input_description,
                    output_description
                FROM level
                WHERE level_id = $1
                """,
                level_id
            )

            rows = await conn.fetch(
                """
                SELECT
                    submission_id,
                    status,
                    result_type,
                    created_at AT TIME ZONE 'Asia/Taipei' AS time,
                    code,
                    error_message,
                    judge_data,
                    error_analysis
                FROM submission_logs
                WHERE user_id = $1
                  AND level_id = $2
                ORDER BY created_at DESC
                LIMIT 10
                """,
                user_id,
                level_id
            )

        level_info = (
            dict(level_row)
            if level_row
            else {
                "level_id": level_id,
                "title": "",
                "description": "",
                "input_description": "",
                "output_description": ""
            }
        )

        row_dicts = [dict(row) for row in rows]

        # ==========================================
        # 2. DB connection 已釋放後，才執行 AI
        # 最多同時分析 3 筆。
        # ==========================================
        processed = await asyncio.gather(*[
            _process_timeline_row(
                row,
                level_info
            )
            for row in row_dicts
        ])

        # ==========================================
        # 3. 只把新產生的分析寫回 DB
        # ==========================================
        async with pool.acquire() as conn:
            for row, result in zip(row_dicts, processed):
                if result["needs_save"]:
                    await conn.execute(
                        """
                        UPDATE submission_logs
                        SET
                            result_type = $1,
                            error_analysis = $2,
                            analyzed_at = CURRENT_TIMESTAMP
                        WHERE submission_id = $3
                        AND user_id = $4
                        """,
                        result["result_type"],
                        json.dumps(
                            result["analysis"],
                            ensure_ascii=False
                        ),
                        row["submission_id"],
                        user_id
                    )

                    if result["tokens"] > 0:
                        try:
                            await conn.execute(
                                """
                                INSERT INTO api_token_logs (
                                    user_id,
                                    level_id,
                                    feature_name,
                                    model_used,
                                    total_tokens
                                )
                                VALUES ($1, $2, $3, $4, $5)
                                """,
                                user_id,
                                level_id,
                                "error_timeline",
                                "gpt-5.4-mini",
                                result["tokens"]
                            )
                        except Exception as db_err:
                            print(
                                "Token 紀錄寫入失敗 "
                                f"(Error Timeline): {db_err}"
                            )

                # 舊資料如果是成功紀錄，也順便補上 accepted。
                elif (
                    row.get("result_type") is None
                    and result["result_type"] == "accepted"
                ):
                    await conn.execute(
                        """
                        UPDATE submission_logs
                        SET result_type = 'accepted'
                        WHERE submission_id = $1
                          AND user_id = $2
                        """,
                        row["submission_id"],
                        user_id
                    )

        # ==========================================
        # 4. 封裝前端目前需要的格式
        # analysis.js 不需要修改
        # ==========================================
        timeline = []

        for row, result in zip(row_dicts, processed):
            item = {
                "id": row["submission_id"],
                "time": row["time"].strftime("%m/%d %H:%M"),
                "status": row["status"],
                "result_type": result["result_type"],
                "code": row["code"],
                "raw_error": row["error_message"] or ""
            }

            if (
                row["status"] == "error"
                and result["analysis"]
            ):
                item["refined"] = result["analysis"]

            timeline.append(item)

        return {
            "timeline": timeline
        }

    except Exception as e:
        print(f"時間軸 API 錯誤: {e}")
        raise HTTPException(
            status_code=500,
            detail="取得紀錄失敗"
        )

# 舊 submission 的 result_type 可能是 NULL（只有該玩家打開時光機時才會補寫），
# 統計時用和 _infer_legacy_result_type 相同的規則即時推斷，避免錯誤次數被低估。
EFFECTIVE_RESULT_TYPE_SQL = """
    COALESCE(
        {p}result_type,
        CASE
            WHEN {p}status = 'correct' THEN 'accepted'
            WHEN {p}error_message LIKE '%安全攔截%'
              OR {p}error_message LIKE '%Security Violation%' THEN 'security_violation'
            WHEN {p}error_message LIKE '%編譯超時%' THEN 'compile_timeout'
            WHEN {p}error_message LIKE '%編譯錯誤%'
              OR {p}error_message LIKE '%Compile Error%' THEN 'compile_error'
            WHEN {p}error_message LIKE '%執行時期錯誤%'
              OR {p}error_message LIKE '%Runtime Error%' THEN 'runtime_error'
            WHEN {p}error_message LIKE '%答案錯誤%'
              OR {p}error_message LIKE '%Wrong Answer%' THEN 'wrong_answer'
            WHEN {p}error_message LIKE '%執行逾時%'
              OR {p}error_message LIKE '%Time Limit Exceeded%' THEN 'time_limit_exceeded'
            ELSE 'system_error'
        END
    )
"""


def _effective_result_type(prefix: str = "") -> str:
    return EFFECTIVE_RESULT_TYPE_SQL.replace("{p}", prefix)


@router.get("/api/user/comparison/{level_id}")
async def get_level_comparison(
    level_id: int,
    user_id: int = Depends(get_current_user)
):
    pool = await db.get_async_db_connection()

    try:
        async with pool.acquire() as conn:

            # ==========================================
            # 1. 玩家自己的闖關資料
            # ==========================================

            first_pass_at = await conn.fetchval(
                """
                SELECT MIN(created_at)
                FROM submission_logs
                WHERE user_id = $1
                  AND level_id = $2
                  AND status = 'correct'
                """,
                user_id,
                level_id
            )

            if first_pass_at:
                user_attempts = await conn.fetchval(
                    """
                    SELECT COUNT(*)
                    FROM submission_logs
                    WHERE user_id = $1
                      AND level_id = $2
                      AND created_at <= $3
                    """,
                    user_id,
                    level_id,
                    first_pass_at
                )
            else:
                # 尚未通關就顯示目前已經嘗試幾次
                user_attempts = await conn.fetchval(
                    """
                    SELECT COUNT(*)
                    FROM submission_logs
                    WHERE user_id = $1
                      AND level_id = $2
                    """,
                    user_id,
                    level_id
                )

            user_best_time = await conn.fetchval(
                """
                SELECT time_spent
                FROM user_level
                WHERE user_id = $1
                  AND level_id = $2
                  AND status = 'completed'
                """,
                user_id,
                level_id
            )

            # ==========================================
            # 2. 同關卡玩家：通關所需嘗試次數中位數
            # ==========================================

            attempt_stats = await conn.fetchrow(
                """
                WITH first_pass AS (
                    SELECT
                        user_id,
                        MIN(created_at) AS first_pass_at
                    FROM submission_logs
                    WHERE level_id = $1
                      AND status = 'correct'
                    GROUP BY user_id
                ),
                attempts_to_pass AS (
                    SELECT
                        fp.user_id,
                        COUNT(s.submission_id) AS attempts
                    FROM first_pass fp
                    JOIN submission_logs s
                      ON s.user_id = fp.user_id
                     AND s.level_id = $1
                     AND s.created_at <= fp.first_pass_at
                    GROUP BY fp.user_id
                )
                SELECT
                    COUNT(*) AS player_count,
                    (
                        PERCENTILE_CONT(0.5)
                        WITHIN GROUP (ORDER BY attempts)
                    )::DOUBLE PRECISION AS median_attempts
                FROM attempts_to_pass
                """,
                level_id
            )

            # ==========================================
            # 3. 同關卡玩家：最佳通關時間中位數
            # ==========================================

            time_stats = await conn.fetchrow(
                """
                SELECT
                    COUNT(*) AS player_count,
                    (
                        PERCENTILE_CONT(0.5)
                        WITHIN GROUP (ORDER BY time_spent)
                    )::DOUBLE PRECISION AS median_time
                FROM user_level
                WHERE level_id = $1
                  AND status = 'completed'
                  AND time_spent IS NOT NULL
                """,
                level_id
            )

            # ==========================================
            # 4. 玩家自己的錯誤類型
            # ==========================================

            user_errors = await conn.fetchrow(
                f"""
                WITH typed AS (
                    SELECT {_effective_result_type()} AS rt
                    FROM submission_logs
                    WHERE user_id = $1
                      AND level_id = $2
                )
                SELECT
                    COUNT(*) FILTER (
                        WHERE rt = 'compile_error'
                    ) AS compile_error,

                    COUNT(*) FILTER (
                        WHERE rt = 'wrong_answer'
                    ) AS wrong_answer,

                    COUNT(*) FILTER (
                        WHERE rt = 'runtime_error'
                    ) AS runtime_error,

                    COUNT(*) FILTER (
                        WHERE rt = 'time_limit_exceeded'
                    ) AS time_limit_exceeded

                FROM typed
                """,
                user_id,
                level_id
            )

            # ==========================================
            # 5. 同關卡玩家平均錯誤類型
            #
            # 先以「每位玩家」計算，再取平均。
            # 沒發生某種錯誤的玩家會算 0，
            # 不會只平均發生過該錯誤的人。
            # ==========================================

            group_errors = await conn.fetchrow(
                f"""
                WITH typed AS (
                    -- 參與者 = 這關有任何提交的玩家；沒發生某錯誤的玩家計為 0
                    SELECT
                        user_id,
                        {_effective_result_type()} AS rt
                    FROM submission_logs
                    WHERE level_id = $1
                ),
                error_counts AS (
                    SELECT
                        user_id,
                        COUNT(*) FILTER (WHERE rt = 'compile_error') AS compile_error,
                        COUNT(*) FILTER (WHERE rt = 'wrong_answer') AS wrong_answer,
                        COUNT(*) FILTER (WHERE rt = 'runtime_error') AS runtime_error,
                        COUNT(*) FILTER (WHERE rt = 'time_limit_exceeded') AS time_limit_exceeded
                    FROM typed
                    GROUP BY user_id
                )

                SELECT
                    COUNT(*) AS player_count,

                    AVG(compile_error)::DOUBLE PRECISION
                        AS avg_compile_error,

                    AVG(wrong_answer)::DOUBLE PRECISION
                        AS avg_wrong_answer,

                    AVG(runtime_error)::DOUBLE PRECISION
                        AS avg_runtime_error,

                    AVG(time_limit_exceeded)::DOUBLE PRECISION
                        AS avg_time_limit_exceeded

                FROM error_counts
                """,
                level_id
            )

        completed_players = int(attempt_stats["player_count"] or 0)
        timed_players = int(time_stats["player_count"] or 0)
        participants = int(group_errors["player_count"] or 0)


        performance_available = True
        errors_available = True

        return {
            "passed": first_pass_at is not None,

            "performance": {
                "available": performance_available,
                "player_count": completed_players,
                "user_attempts": int(user_attempts or 0),
                "median_attempts": (
                    round(attempt_stats["median_attempts"], 1)
                    if performance_available
                    and attempt_stats["median_attempts"] is not None
                    else None
                ),
                "user_best_time": user_best_time,
                "median_best_time": (
                    round(time_stats["median_time"])
                    if performance_available
                    and time_stats["median_time"] is not None
                    else None
                )
            },

            "errors": {
                "available": errors_available,
                "player_count": participants,

                "user": {
                    "compile_error": int(
                        user_errors["compile_error"] or 0
                    ),
                    "wrong_answer": int(
                        user_errors["wrong_answer"] or 0
                    ),
                    "runtime_error": int(
                        user_errors["runtime_error"] or 0
                    ),
                    "time_limit_exceeded": int(
                        user_errors["time_limit_exceeded"] or 0
                    )
                },

                "average": {
                    "compile_error": round(
                        group_errors["avg_compile_error"] or 0,
                        1
                    ),
                    "wrong_answer": round(
                        group_errors["avg_wrong_answer"] or 0,
                        1
                    ),
                    "runtime_error": round(
                        group_errors["avg_runtime_error"] or 0,
                        1
                    ),
                    "time_limit_exceeded": round(
                        group_errors["avg_time_limit_exceeded"] or 0,
                        1
                    )
                }
            }
        }

    except Exception as e:
        print(f"玩家比較資料取得失敗: {e}")
        raise HTTPException(
            status_code=500,
            detail="比較資料暫時無法取得"
        )