import { AppError } from './platform.js';

// 「YYYY-MM」形式の月か確認
export function validMonth(month) {
  return typeof month === 'string'
    && /^20\d{2}-(0[1-9]|1[0-2])$/.test(month);
}

// 指定した月の前月を取得
export function previousMonth(month) {
  if (!validMonth(month)) {
    throw new AppError('月が不正です', 400);
  }

  const [year, number] = month.split('-').map(Number);

  return number === 1
    ? `${year - 1}-12`
    : `${year}-${String(number - 1).padStart(2, '0')}`;
}

// 日本時間で、終了した直近の月を取得
export function latestCompletedMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit'
  }).formatToParts(now);

  const year = parts.find(part => part.type === 'year').value;
  const month = parts.find(part => part.type === 'month').value;

  return previousMonth(`${year}-${month}`);
}

// 星数が0〜5の整数か確認
export function starValue(value) {
  return Number.isInteger(value) && value >= 0 && value <= 5;
}

// 指定した月から、星0が何か月連続しているか確認
// 未入力の月は星0として扱わない
export function zeroStreak(badges = {}, month) {
  let count = 0;

  while (badges[month]?.star === 0) {
    count++;
    month = previousMonth(month);
  }

  return count;
}

// 使用回数が1増えた招待リンクを特定
export function inviteMatch(before, after) {
  const increases = after
    .map(invite => ({
      code: invite.code,
      delta: (invite.uses || 0)
        - (before[invite.code] ?? invite.uses ?? 0)
    }))
    .filter(invite => invite.delta > 0);

  return increases.length === 1 && increases[0].delta === 1
    ? increases[0].code
    : null;
}

// Discordへ反映する変更内容を作成
export function buildPlan(
  users,
  members,
  month,
  roleIds,
  protectedIds = [],
  completed = latestCompletedMonth()
) {
  if (!validMonth(month)) {
    throw new AppError('対象月が不正です', 400);
  }

  // 今月・未来月の転送は許可しない
  if (month > completed) {
    throw new AppError('転送は完了した月のみ可能です', 400);
  }

  return Object.keys(users).sort().map(id => {
    const user = users[id];
    const member = members[id];
    const star = user.badges?.[month]?.star;
    const streak = zeroStreak(user.badges, month);

    const current = (member?.roleIds || [])
      .filter(role => roleIds.includes(role))
      .sort();

    const base = {
      discordId: id,
      discordName: member?.discordName || user.discordName || id,
      star: star ?? null,
      zeroStarStreak: streak,
      currentRoleIds: current
    };

    if (!member) {
      return {
        ...base,
        action: 'skip',
        reason: 'Discord未参加'
      };
    }

    if (member.bot) {
      return {
        ...base,
        action: 'skip',
        reason: 'Botは対象外'
      };
    }

    if (!starValue(star)) {
      return {
        ...base,
        action: 'skip',
        reason: '星数未入力'
      };
    }

    // 過去月は記録の閲覧・保存のみ
    // ロール変更・退去は最新完了月のみ実行
    if (month !== completed) {
      return {
        ...base,
        action: 'skip',
        reason: '過去月は履歴確認のみ。最新完了月を選択してください'
      };
    }

    // 2か月連続で星0の場合
    if (streak >= 2) {
      if (protectedIds.includes(id) || member.owner) {
        return {
          ...base,
          action: 'blocked',
          reason: '保護対象・サーバーオーナー'
        };
      }

      return {
        ...base,
        action: member.kickable ? 'kick' : 'blocked',
        reason: member.kickable
          ? '2か月連続⭐0'
          : 'キック権限またはロール階層不足'
      };
    }

    // 星0は星ロールなし、それ以外は対応する星ロール
    const target = star === 0 ? null : roleIds[star];

    if (star === 0 && current.length === 0) {
      return {
        ...base,
        action: 'none',
        targetRoleId: null,
        reason: '星ロールなし（変更不要）'
      };
    }

    if (current.length === 1 && current[0] === target) {
      return {
        ...base,
        action: 'none',
        targetRoleId: target,
        reason: '変更なし'
      };
    }

    return {
      ...base,
      action: member.manageable ? 'role' : 'blocked',
      targetRoleId: target,
      reason: member.manageable
        ? (
          star === 0
            ? '⭐1〜⭐5の星ロールをすべて外す'
            : '星ロール変更'
        )
        : 'ロール階層不足'
    };
  });
}
