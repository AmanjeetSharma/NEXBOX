-- Input parameters
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])

-- Get current time from Redis
local time = redis.call("TIME")

local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)

-- Calculate current window boundary
local windowStart = math.floor(now / windowMs) * windowMs

-- Retrieve existing state
local state = redis.call("HMGET", key, "windowStart", "previousCount", "currentCount")

local storedWindow = tonumber(state[1]) or windowStart
local previousCount = tonumber(state[2]) or 0
local currentCount = tonumber(state[3]) or 0

-- Rotate windows
local windowsPassed = math.floor((windowStart - storedWindow) / windowMs)

if windowsPassed == 1 then
    previousCount = currentCount
    currentCount = 0
elseif windowsPassed > 1 then
    previousCount = 0
    currentCount = 0
end

-- Calculate weighted request count
local elapsed = now - windowStart
local weight = 1 - (elapsed / windowMs)

local estimatedCount = (previousCount * weight) + currentCount

-- Check whether the incoming request can be allowed
if estimatedCount + 1 > limit then
    return {0, 0, math.ceil(windowMs / 1000)}
end

-- Consume request quota
currentCount = currentCount + 1

-- Persist updated state
redis.call("HSET", key, "windowStart", windowStart, "previousCount", previousCount, "currentCount", currentCount)

-- Automatically clean up inactive identities
redis.call("PEXPIRE", key, windowMs * 2)

-- Calculate remaining capacity
local remaining = math.max(0, math.floor(limit - estimatedCount - 1))

return {1, remaining, 0}
