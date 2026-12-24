-- Input parameters
local key = KEYS[1]

local limit = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local requestId = ARGV[3]

-- Get current time from Redis
local time = redis.call("TIME")

local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)

-- Calculate rolling window boundary
local windowStart = now - windowMs

-- Remove expired requests
redis.call("ZREMRANGEBYSCORE", key, "-inf", windowStart)

-- Count active requests
local count = redis.call("ZCARD", key)

-- Check whether the limit has been reached
if count >= limit then

    -- Retrieve the oldest active request
    local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")

    local oldestTimestamp = tonumber(oldest[2])

    -- Calculate when the next request can be allowed
    local retryAfterMs = oldestTimestamp + windowMs - now

    local retryAfterSeconds = math.max(1, math.ceil(retryAfterMs / 1000))

    return {0, 0, retryAfterSeconds}
end

-- Record the accepted request
redis.call("ZADD", key, now, requestId)

-- Automatically clean up inactive keys
redis.call("PEXPIRE", key, windowMs)

-- Calculate remaining capacity
local remaining = limit - count - 1

return {1, remaining, 0}
