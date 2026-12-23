import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'clerk/clerk.dart';
import 'convex_client.dart';

class AppUser {
  AppUser(this.id, this.name, this.email, this.role);
  factory AppUser.fromJson(Map<String, dynamic> j) =>
      AppUser(j['_id'], j['name'], j['email'], j['role'] ?? '');
  final String id, name, email;

  /// Role in the business being worked in ('' until one is chosen).
  final String role;
  bool get isManager => role == 'admin' || role == 'manager';
  bool get isAdmin => role == 'admin';
  AppUser withRole(String role) => AppUser(id, name, email, role);
}

/// A business the user belongs to, as listed by `businesses:mine`.
class Business {
  Business(
    this.id,
    this.name,
    this.programme,
    this.role, {
    this.sectors = const [],
    this.archived = false,
    this.isOwner = false,
    this.openCorrectiveActions = 0,
    this.operation = 'mixed',
  });
  factory Business.fromJson(Map<String, dynamic> j) => Business(
    j['_id'],
    j['name'],
    j['programme'],
    j['role'],
    sectors: List<String>.from(j['sectors'] ?? const []),
    archived: j['archived'] ?? false,
    isOwner: j['isOwner'] ?? false,
    openCorrectiveActions: j['openCorrectiveActions'] ?? 0,
    operation: j['operation'] ?? 'mixed',
  );
  final String id, name, programme, role;
  final List<String> sectors;
  final bool archived, isOwner;
  final int openCorrectiveActions;

  /// What kind of operation it is ([operations]); sets the production wording and features.
  final String operation;

  /// Production is on the main nav for everyone but retail.
  bool get producing => operation != 'retail';

  /// Farms (and mixed businesses) harvest from growing areas.
  bool get harvests => operation == 'farm' || operation == 'mixed';

  /// What the production tab is called.
  String get productionLabel => switch (operation) {
    'kitchen' => 'Kitchen',
    'farm' => 'Harvest',
    _ => 'Production',
  };
}

/// The kinds of operation a business can be. Mixed / other gets every production feature.
const operations = {
  'kitchen': 'Kitchen, café or caterer',
  'manufacturer': 'Manufacturer',
  'farm': 'Farm, orchard or grower',
  'retail': 'Retail',
  'mixed': 'Mixed / other',
};

String _today() => DateTime.now().toIso8601String().substring(0, 10);

/// Who is signed in, and which of their [businesses] they're working in. Clerk does the signing in
/// ([Clerk]); this follows it: once Clerk says someone is signed in, `auth:signIn` finds or creates
/// their JamPacked account (and joins any businesses that invited them), then their businesses load.
/// Screens only depend on [user] and [business].
///
/// After signing in the user picks which business they're working in today; that choice is
/// remembered until the end of the day (or until they switch).
class AuthService extends ChangeNotifier {
  AuthService(this.convex, this.clerk) {
    convex.authToken = clerk.token;
    clerk.addListener(_follow);
  }
  final ConvexClient convex;
  final Clerk clerk;
  static const _businessKey = 'business_today';

  AppUser? user;
  bool loading = true;
  List<Business> businesses = [];
  Business? business;

  /// Why a Clerk sign-in didn't become a JamPacked one (e.g. email not verified), or null.
  String? error;
  bool _linking = false;

  /// When the sign-in screen was first shown, so a new account's sign-up can be timed.
  DateTime? signUpStarted;

  Future<void> restore() => _follow();

  /// Clerk changed (it also notifies on token refreshes): link a new sign-in once, clear on sign-out.
  Future<void> _follow() async {
    if (!clerk.signedIn) {
      if (user != null || error != null || loading) _clear();
      return;
    }
    if (user != null || error != null || _linking) return;
    _linking = true;
    try {
      user = AppUser.fromJson(await convex.mutation('auth:signIn'));
      await loadBusinesses(autoPick: true);
    } on ConvexException catch (e) {
      user = null;
      error = e.message;
    } finally {
      _linking = false;
      loading = false;
      notifyListeners();
    }
  }

  void _clear() {
    user = null;
    business = null;
    businesses = [];
    error = null;
    loading = false;
    notifyListeners();
  }

  /// Reports how long signing up took, from first seeing the sign-in screen to creating a first
  /// business, for the owner dashboard. Once per app run; invited people aren't timed.
  void timeSignUp() {
    final (b, started) = (business, signUpStarted);
    if (b == null || started == null) return;
    signUpStarted = null;
    convex.backgroundMutation('analytics:recordTask', {
      'businessId': b.id,
      'task': 'signUp',
      'durationMs': DateTime.now().difference(started).inMilliseconds,
    }).ignore();
  }

  /// Refreshes [businesses]. With [autoPick], reopens today's choice, or the only
  /// business when there is just one.
  Future<void> loadBusinesses({bool autoPick = false}) async {
    final list = await convex.query('businesses:mine');
    businesses = [for (final b in list as List) Business.fromJson(b)];
    if (!autoPick) {
      notifyListeners();
      return;
    }
    final saved = (await SharedPreferences.getInstance())
        .getString(_businessKey)
        ?.split('|');
    final open = businesses.where((b) => !b.archived).toList();
    final today = saved != null && saved.last == _today()
        ? open.where((b) => b.id == saved.first).firstOrNull
        : null;
    final pick = today ?? (open.length == 1 ? open.single : null);
    if (pick != null) await selectBusiness(pick);
  }

  /// Work in [b] for the rest of today.
  Future<void> selectBusiness(Business b) async {
    business = b;
    user = user!.withRole(b.role);
    (await SharedPreferences.getInstance()).setString(
      _businessKey,
      '${b.id}|${_today()}',
    );
    notifyListeners();
  }

  /// Reloads the business list and the current business (after its settings change).
  Future<void> refreshCurrent() async {
    await loadBusinesses();
    final b = businesses.where((x) => x.id == business?.id).firstOrNull;
    if (b != null) await selectBusiness(b);
  }

  /// Back to the business picker.
  Future<void> switchBusiness() async {
    business = null;
    user = user?.withRole('');
    (await SharedPreferences.getInstance()).remove(_businessKey);
    notifyListeners();
    await loadBusinesses();
  }

  /// "Delete my account": JamPacked wipes the person (it refuses if they're a business's last admin),
  /// then Clerk deletes the sign-in. Their business's records stay (7-year retention), as "Deleted user".
  Future<void> deleteAccount() async {
    await convex.mutation('auth:deleteAccount');
    (await SharedPreferences.getInstance()).remove(_businessKey);
    await clerk.deleteAccount();
    _clear();
  }

  Future<void> logout() async {
    (await SharedPreferences.getInstance()).remove(_businessKey);
    await clerk.signOut();
    _clear();
  }
}
