# Data folder per environment

## Why

Owner, 2026-12-27:

> 另外配置文件目录， 需要动态配置， 比如 dev环境需要使用 hangar6-dev   只有生产环境使用 hangar6 并且只有生产环境才考虑 从旧版本升级的事宜

Today every run of the app uses the `hangar6` folder, so development runs work on the same data as the installed app.

## What Changes

- The packaged app uses `hangar6`; a development run uses `hangar6-dev`.
- Upgrades of earlier data run at start in every environment, decided by a recorded data version.

## Not included

- Copying existing data from `hangar6` to `hangar6-dev`.
- A user setting for the folder.
