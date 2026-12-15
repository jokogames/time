require "test_helper"

class SessionsControllerTest < ActionDispatch::IntegrationTest
  test "signs in with the Joko Games account, then back to the page" do
    query = sign_in
    assert_redirected_to "/time/timeline"
    assert_equal [ "time", "code", "S256" ], query.values_at("client_id", "response_type", "code_challenge_method")
    assert_equal "http://localhost/time/auth/callback", query["redirect_uri"]
    follow_redirect!
    assert_select "meta[name=player][content='42']"

    sign_in(preferred_username: "renamed")
    assert_equal [ "renamed" ], User.pluck(:username)
  end

  test "refuses a token that is not for us" do
    stranger = OpenSSL::PKey::RSA.new(2048)
    [ { aud: "rts" }, { iss: "https://evil.example" }, { exp: 1.hour.ago.to_i }, { nonce: "other" }, { key: stranger } ].each do |claims|
      sign_in(**claims)
      assert_redirected_to "/time", claims.keys.inspect
      assert_equal 0, User.count
    end
  end

  test "refuses an answer nobody asked for" do
    get auth_callback_path, params: { code: "abc", state: "x" }
    assert_redirected_to "/time"
    post login_path
    get auth_callback_path, params: { code: "abc", state: "wrong" }
    assert_redirected_to "/time"
    assert_equal 0, User.count
  end

  test "never goes back to another site" do
    post login_path, params: { back: "//evil.example" }
    state = Rack::Utils.parse_query(URI(response.location).query)
    with_joko(-> { id_token(nonce: state["nonce"]) }) { get auth_callback_path, params: { code: "abc", state: state["state"] } }
    assert_redirected_to "/time"
  end

  test "signs out, and erases everything on request" do
    sign_in
    delete logout_path
    get "/time"
    assert_select "meta[name=player]", 0
    assert_equal 1, User.count

    sign_in
    User.last.exchange(0, [ { uid: "a", kind: "city", at: 1, deleted: false, data: {} } ])
    delete erase_path
    assert_equal [ 0, 0 ], [ User.count, Item.count ]
  end
end
