# A Joko Games player who signed in here. `sub` is their number on jokogames.com.
class User < ApplicationRecord
  has_many :items, dependent: :delete_all
  validates :sub, :username, presence: true

  def self.from_claims(claims)
    user = find_or_initialize_by(sub: claims.fetch("sub"))
    user.update!(username: claims["preferred_username"].presence || "Joko")
    user
  end

  # Stores the changes sent by one of the player's browsers, the latest edit of an item winning, and
  # returns what that browser has not seen yet. `rev` counts the exchanges that changed something.
  def exchange(since, changes)
    with_lock do
      if changes.any?
        known = items.where(uid: changes.pluck(:uid)).index_by(&:uid)
        fresh = changes.select { |c| known[c[:uid]].nil? || c[:at] > known[c[:uid]].at }
        if fresh.any?
          update!(rev: rev + 1)
          fresh.each { |c| (known[c[:uid]] ||= items.new(uid: c[:uid])).update!(**c.except(:uid), rev: rev) }
          raise ArgumentError, "too many items" if items.count > Item::PER_USER
        end
      end
      # A browser ahead of this account (its data was erased) starts over.
      since = 0 if since > rev
      { rev: rev, items: items.where("rev > ?", since).map(&:to_change) }
    end
  end
end
