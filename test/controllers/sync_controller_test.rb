require "test_helper"

class SyncControllerTest < ActionDispatch::IntegrationTest
  def sync(since, *items)
    post "/time/sync", params: { since:, items: }, as: :json
    response.parsed_body
  end

  def item(uid, at, data = {}, **more) = { uid:, kind: "event", at:, data:, deleted: false }.merge(more)

  test "needs a player" do
    sync 0
    assert_response :unauthorized
  end

  test "a second browser gets what the first sent, and the latest edit wins" do
    sign_in
    first = sync(0, item("a", 10, { title: "Lunch", days: [ 1, 2 ] }), item("b", 10))
    assert_equal 1, first["rev"]
    assert_equal({ "title" => "Lunch", "days" => [ 1, 2 ] }, sync(0)["items"].find { |i| i["uid"] == "a" }["data"])
    assert_empty sync(1)["items"]

    assert_equal 1, sync(1, item("a", 5, { title: "Older" }))["rev"]
    later = sync(1, item("a", 20, { title: "Dinner" }), item("b", 20, deleted: true))
    assert_equal [ 2, %w[a b] ], [ later["rev"], later["items"].pluck("uid").sort ]
    assert_equal [ "Dinner", true ], [ Item.find_by(uid: "a").data["title"], Item.find_by(uid: "b").deleted ]
  end

  test "a browser that knows more than the account starts over" do
    sign_in
    sync(0, item("a", 10))
    assert_equal 1, sync(99)["items"].size
  end

  test "a clock running ahead does not win forever" do
    sign_in
    sync(0, item("a", 10.years.from_now.to_i * 1000))
    assert_operator Item.last.at, :<=, 2.minutes.from_now.to_i * 1000
  end

  test "players never see each other's things" do
    sign_in
    sync(0, item("a", 10, { title: "Mine" }))
    sign_in(sub: "43")
    assert_empty sync(0)["items"]
    sync(0, item("a", 99, { title: "Theirs" }))
    assert_equal "Mine", User.find_by(sub: "42").items.sole.data["title"]
  end

  test "refuses what it does not know, all or nothing" do
    sign_in
    [ item("a", 1, kind: "virus"), item("A b", 1), item("a", 1, { notes: "x" * 9000 }), "text" ].each do |bad|
      sync(0, item("ok", 1), bad)
      assert_response :unprocessable_entity
      assert_equal 0, Item.count
    end
    post "/time/sync", params: { since: 0, items: Array.new(Item::BATCH + 1) { item("a", 1) } }, as: :json
    assert_response :unprocessable_entity
  end
end
