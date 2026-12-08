const DAY = 24 * 60 * 60 * 1000;

// "New this week" = joined in the last 7 days; "this month" = last 30 days (rolling windows, not calendar).
const joinWindows = (now = new Date()) => ({
  week: new Date(now.getTime() - 7 * DAY),
  month: new Date(now.getTime() - 30 * DAY),
});

module.exports = { joinWindows };
