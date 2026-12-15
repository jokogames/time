# One thing a player keeps: a city, an alarm, a calendar event, a moment of their timeline... The
# browser owns the meaning of `data`. `at` is when it was last edited, in milliseconds, by the
# browser's clock; a deleted item stays, emptied, so the player's other browsers learn of it.
class Item < ApplicationRecord
  KINDS = %w[city alarm timer countdown event moment pref].freeze
  BATCH = 500
  PER_USER = 10_000
  MAX_BYTES = 8.kilobytes

  belongs_to :user
  validates :uid, format: /\A[a-z0-9-]{1,40}\z/
  validates :kind, inclusion: KINDS
  validate { errors.add(:data, :too_long, count: MAX_BYTES) if data.to_json.bytesize > MAX_BYTES }

  before_validation do
    self.data = {} if deleted
    # An edit from a browser whose clock runs ahead must not win forever.
    self.at = [ at, (Time.now.to_f * 1000).to_i + 60_000 ].min
  end

  def to_change = { uid:, kind:, data:, at:, deleted: }
end
