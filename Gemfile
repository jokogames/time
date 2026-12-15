source "https://rubygems.org"

gem "rails", "~> 8.1.4", ">= 8.1.4.1"
# The asset pipeline
gem "propshaft"
gem "sqlite3", ">= 2.1"
gem "puma", ">= 5.0"
# JavaScript modules without a build step
gem "importmap-rails"
# Checks the ID tokens of the Joko Games sign-in
gem "jwt", "~> 3.1"
gem "rails-i18n", "~> 8.1"

# Windows does not include zoneinfo files, so bundle the tzinfo-data gem
gem "tzinfo-data", platforms: %i[ windows jruby ]

# Reduces boot times through caching; required in config/boot.rb
gem "bootsnap", require: false

group :development, :test do
  gem "debug", platforms: %i[ mri windows ], require: "debug/prelude"
  gem "bundler-audit", require: false
  gem "brakeman", require: false
  gem "rubocop-rails-omakase", require: false
end

group :development do
  gem "web-console"
end
